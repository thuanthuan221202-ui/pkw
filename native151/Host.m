// A local-only host. No game data, accounts, or external network clients.
#import <Foundation/Foundation.h>
#import <JavaScriptCore/JavaScriptCore.h>
#import <TargetConditionals.h>
#import <mach-o/ldsyms.h>
#import <netinet/in.h>
#import <netinet/tcp.h>
#import <sys/socket.h>
#import <poll.h>
#import <unistd.h>
#import <errno.h>
#import <zlib.h>

static const size_t limit = 5000000;
static NSURL *saveURL, *diagURL;
static NSString *engine;
static JSContext *current;
static int activeClientFd = -1;
#if TARGET_OS_IOS
static NSBundle *gUnityFramework;
static int32_t gLastSyncedPetId = 0;
static volatile int32_t gArenaPatchTicks = 0;
static volatile BOOL gForceArenaUnlockCheck = NO;
#endif
static BOOL localCacheReady;
static void note(NSString *event) {
    @synchronized (diagURL) {
        NSString *before = [NSString stringWithContentsOfURL:diagURL encoding:NSUTF8StringEncoding error:nil];
        if (!before || before.length > 12000) before = @"";
        NSString *line = [NSString stringWithFormat:@"%@%@ %@\n",before,[NSDate date],event];
        [line writeToURL:diagURL atomically:YES encoding:NSUTF8StringEncoding error:nil];
    }
}
static BOOL sendAll(int fd, const void *data, size_t length) {
    const uint8_t *bytes = data;
    while (length) {
        ssize_t n = send(fd,bytes,length,0);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return NO;
        bytes += n;
        length -= n;
    }
    return YES;
}
// Match the desktop launcher. Bootstrap only the five versioned game tables.
// Never reset the player's save, inventory, or unrelated preferences.
static BOOL prepareTables(NSDictionary *tables, NSURL *docs, NSUserDefaults *prefs) {
    NSDictionary *keys=@{@"pet":@"pets",@"cam":@"camps",@"avatar":@"avatars",
                         @"fairyland":@"fairyland",@"linhthu":@"linhthus"};
    if(![tables isKindOfClass:NSDictionary.class] || tables.count!=keys.count || !docs || !prefs)return NO;
    for(NSString *key in keys){
        NSData *data=tables[key];
        if(![data isKindOfClass:NSData.class] || !data.length)return NO;
        id obj=[NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if(!([obj isKindOfClass:NSArray.class] || [obj isKindOfClass:NSDictionary.class]) || ![obj count])return NO;
    }
    for(NSString *key in keys){
        NSURL *file=[docs URLByAppendingPathComponent:[key stringByAppendingString:@"_configs.json"]];
        NSData *data=tables[key];
        if(![[NSData dataWithContentsOfURL:file] isEqualToData:data]){
            if(![data writeToURL:file options:NSDataWritingAtomic error:nil] ||
               ![[NSData dataWithContentsOfURL:file] isEqualToData:data])return NO;
        }
    }
    for(NSString *key in keys){
        NSString *setting=[@"poki_reborn_version_" stringByAppendingString:keys[key]];
        NSInteger version=[key isEqualToString:@"cam"] ? 3800 : 15101;
        [prefs setInteger:version forKey:setting];
        if([prefs integerForKey:setting]!=version)return NO;
    }
    return YES;
}
static BOOL sendPacket(int fd, NSData *payload) {
    if (!payload.length || payload.length > limit) return NO;
    uint8_t flags = 0x80;
    if (payload.length > 1024) {
        uLongf n = compressBound(payload.length);
        NSMutableData *z = [NSMutableData dataWithLength:n];
        if (compress2(z.mutableBytes,&n,payload.bytes,payload.length,Z_DEFAULT_COMPRESSION) != Z_OK) return NO;
        z.length = n;
        payload = z;
        flags |= 0x20;
    }
    uint32_t size = htonl((uint32_t)payload.length);
    int count = payload.length > 65535 ? 4 : 2;
    if (count == 4) flags |= 8;
    NSMutableData *frame=[NSMutableData dataWithCapacity:1+count+payload.length];
    [frame appendBytes:&flags length:1];
    [frame appendBytes:((uint8_t *)&size)+4-count length:count];
    [frame appendData:payload];
    return sendAll(fd,frame.bytes,frame.length);
}
static NSDictionary *runJS(JSContext *ctx, NSDictionary *msg) {
    NSData *wire = [NSJSONSerialization dataWithJSONObject:msg options:0 error:nil];
    NSString *input = [[NSString alloc] initWithData:wire encoding:NSUTF8StringEncoding];
    JSValue *reply = [ctx[@"pkCall"] callWithArguments:@[input]];
    if (ctx.exception || !reply.isString) { note(@"JS response failed"); return nil; }
    NSData *json = [[reply toString] dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *result = [NSJSONSerialization JSONObjectWithData:json options:0 error:nil];
    if (![result[@"ok"] boolValue]) { note(@"Offline command failed"); return nil; }
    NSString *state = result[@"state"];
    if (state.length && ![state writeToURL:saveURL atomically:YES encoding:NSUTF8StringEncoding error:nil]) {
        note(@"Cannot save. Keeping last good state"); return nil;
    }
    return result;
}
static JSContext *openStore(void) {
    JSContext *ctx=[JSContext new];
    [ctx evaluateScript:engine];
    if(ctx.exception || [ctx[@"pkCall"] isUndefined]){note(@"JS engine unavailable");return nil;}
    NSString *state=@"";
    if([[NSFileManager defaultManager] fileExistsAtPath:saveURL.path]){
        state=[NSString stringWithContentsOfURL:saveURL encoding:NSUTF8StringEncoding error:nil];
        if(!state.length){note(@"Save unreadable");return nil;}
    }
    if(!runJS(ctx,@{@"op":@"open",@"state":state,@"cache":@(localCacheReady),@"nonce":NSUUID.UUID.UUIDString}))return nil;
    return ctx;
}
#if TARGET_OS_IOS
static BOOL loadProfile(NSBundle *, NSString *, NSString *, BOOL);
static BOOL inTransition = NO;
#endif
static NSDictionary *panelCall(NSDictionary *request) {
    @synchronized(saveURL) {
        JSContext *ctx=current ?: openStore();
        if(!ctx)return nil;
        NSDictionary *response=runJS(ctx,@{@"op":@"panel",@"request":request});
#if TARGET_OS_IOS
        NSDictionary *transition=response[@"transition"];
        if(transition){
            BOOL loaded=loadProfile(gUnityFramework,transition[@"wire"],transition[@"previousWire"],YES);
            NSString *candidate=transition[@"candidate"];
            BOOL saved=loaded && candidate.length && [candidate writeToURL:saveURL atomically:YES encoding:NSUTF8StringEncoding error:nil];
            NSDictionary *done=runJS(ctx,@{@"op":@"finishProfile",@"commit":@(saved)});
            if(!saved || !done){
                if (!saved && loaded) loadProfile(gUnityFramework,transition[@"previousWire"],nil,NO);
                note(@"Profile transition cancelled");
                return @{@"status":@409,@"value":@{@"ok":@NO,@"error":@"Chưa thể tải hồ sơ. Hãy trở về sảnh rồi thử lại."}};
            }
            gLastSyncedPetId=[transition[@"pid"] intValue];
            gArenaPatchTicks=0;gForceArenaUnlockCheck=YES;
            note(@"Profile loaded in Home; session preserved");
        }
#endif
        return response[@"admin"];
    }
}
#if TARGET_OS_IOS









static void applyLiveSyncToUnity(NSBundle *framework, NSDictionary *sync);
static void syncClientPet(int32_t pid) {
    if (pid <= 0 || inTransition) return;
    @synchronized(saveURL) {
        if (!current || activeClientFd < 0 || pid == gLastSyncedPetId) return;
        NSDictionary *res = runJS(current, @{@"op": @"sync_pet", @"pid": @(pid)});
        if (res && [res[@"synced"] boolValue]) {
            gLastSyncedPetId = pid;
            if ([res[@"marker"] length]) note(res[@"marker"]);
        }
    }
}
#import "Panel.h"
#import "LocalConfig.h"








#endif
static BOOL callEngine(int fd, JSContext *ctx, NSDictionary *msg, double *due) {
    NSDictionary *result;
    @synchronized(saveURL) {result=runJS(ctx,msg);}
#if TARGET_OS_IOS
    if([result[@"sweep"] intValue]>0){
        int count=chooseSweeps([result[@"sweep"] intValue]);
        @synchronized(saveURL){ result=runJS(ctx,@{@"op":@"sweep",@"count":@(count)});}
    }
#endif
    if(!result)return NO;
    double d = [result[@"delay"] doubleValue];
    *due = d < 0 ? -1 : CFAbsoluteTimeGetCurrent() + d/1000.;
    NSUInteger sent=0;
    for (NSDictionary *entry in result[@"events"]) {
        NSData *packet = [[NSData alloc] initWithBase64EncodedString:entry[@"payload"] options:0];
        if (!sendPacket(fd,packet)) {note(@"Local write failed");return NO;}
        sent+=packet.length;
    }
    if([result[@"marker"] length]){
        NSString *mk = result[@"marker"];
        note([NSString stringWithFormat:@"%@ (%lu raw bytes)",mk,(unsigned long)sent]);
#if TARGET_OS_IOS
        if ([mk hasPrefix:@"Game command InitGameArenaPVP"] ||
            [mk hasPrefix:@"Game command StartGame"]) {
            @synchronized(saveURL) { gArenaPatchTicks = 16; }
        } else if ([mk hasPrefix:@"Game command ExitRoom"]) {
            @synchronized(saveURL) { gArenaPatchTicks = 0; gForceArenaUnlockCheck = YES; }
        }
#endif
    }
    return YES;
}
static BOOL drainFrames(int fd, JSContext *ctx, NSMutableData *pending, double *due) {
    while (pending.length >= 3) {
        @autoreleasepool {
            const uint8_t *p = pending.bytes;
            if ((p[0] & ~0x28) != 0x80) { note(@"Unknown packet format"); return NO; }
            int head = p[0]&8 ? 5 : 3;
            if (pending.length < head) return YES;
            uint32_t size = 0;
            for (int i=1; i<head; i++) size = (size<<8) | p[i];
            if (!size || size > limit) return NO;
            if (pending.length < size+head) return YES;
            NSData *body;
            if (p[0]&0x20) {
                uLongf n = limit;
                NSMutableData *plain = [NSMutableData dataWithLength:n];
                if (uncompress(plain.mutableBytes,&n,p+head,size) != Z_OK) return NO;
                plain.length = n;
                body = plain;
            } else body = [NSData dataWithBytes:p+head length:size];
            [pending replaceBytesInRange:NSMakeRange(0,head+size) withBytes:NULL length:0];
            if (!callEngine(fd,ctx,@{@"op":@"frame",@"frame":[body base64EncodedStringWithOptions:0]},due)) return NO;
        }
    }
    return YES;
}
static void serve(int fd) {
    int yes=1;
    setsockopt(fd,SOL_SOCKET,SO_NOSIGPIPE,&yes,sizeof(yes));
    setsockopt(fd,IPPROTO_TCP,TCP_NODELAY,&yes,sizeof(yes));
    struct timeval timeout = {10,0};
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof(timeout));
    JSContext *ctx;
    @synchronized(saveURL){
        ctx=openStore();current=ctx;activeClientFd=fd;
#if TARGET_OS_IOS
        gLastSyncedPetId = 0;
#endif
    }
    if(!ctx){@synchronized(saveURL){if(activeClientFd==fd)activeClientFd=-1;}return;}
    double due = -1;
    NSMutableData *pending = [NSMutableData data];
    struct pollfd pollfd = {fd,POLLIN,0};
    uint8_t buf[16384];
    for (;;) {
        @autoreleasepool {
            int ms = due < 0 ? -1 : (int)MIN(60000,MAX(0,ceil((due-CFAbsoluteTimeGetCurrent())*1000)));
            int rc = poll(&pollfd,1,ms);
            if (rc < 0 && errno == EINTR) continue;
            if (rc < 0) return;
            if (!rc) {
                if (!callEngine(fd,ctx,@{@"op":@"poll"},&due)) return;
                continue;
            }
            ssize_t n = recv(fd,buf,sizeof(buf),0);
            if (n < 0 && errno == EINTR) continue;
            if (n <= 0) return;
            [pending appendBytes:buf length:(NSUInteger)n];
            if (!drainFrames(fd,ctx,pending,&due)) return;
        }
    }
}
static BOOL listenLocal(uint16_t port) {
    int listener = socket(AF_INET,SOCK_STREAM,0);
    if (listener == -1) return NO;
    struct sockaddr_in address = {0};
    address.sin_len = sizeof(address);
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    address.sin_port = htons(port);
    int one=1;
    setsockopt(listener,SOL_SOCKET,SO_REUSEADDR,&one,sizeof(one));
    if (bind(listener,(struct sockaddr *)&address,sizeof(address)) || listen(listener,2)) {
        close(listener); return NO;
    }
    note(@"Loopback listening");
    dispatch_async(dispatch_queue_create("local.game",DISPATCH_QUEUE_SERIAL),^{
        for (;;) {
            int fd = accept(listener,NULL,NULL);
            if (fd < 0 && errno == EINTR) continue;
            if (fd < 0) break;
            @autoreleasepool {
                note(@"Connected");
                @try { serve(fd); } @catch (NSException *ex) { note(@"Local session error"); }
                @synchronized(saveURL){current=nil;if(activeClientFd==fd)activeClientFd=-1;}
                close(fd);
                note(@"Disconnected");
            }
        }
        close(listener);
    });
    return YES;
}

#if TARGET_OS_IOS
@protocol UnityEntry
+ (id<UnityEntry>)getInstance;
- (void)setExecuteHeader:(const struct mach_header_64 *)header;
- (void)runUIApplicationMainWithArgc:(int)argc argv:(char **)argv;
@end
@protocol ConfigEntry
+ (id<ConfigEntry>)remoteConfig;
- (void)setDefaults:(NSDictionary *)defaults;
@end
static void loadDefaults(NSDictionary *defaults) {
    @try {
        Class cls = NSClassFromString(@"FIRRemoteConfig");
        if (![cls respondsToSelector:@selector(remoteConfig)]) { note(@"Config class unavailable"); return; }
        id<ConfigEntry> config = [(Class<ConfigEntry>)cls remoteConfig];
        if (!config) { note(@"Config not ready"); return; }
        [config setDefaults:defaults];
        note(@"Local defaults registered");
    } @catch (NSException *ex) { note(@"Local defaults unavailable"); }
}
// Clear ONLY stale Firebase RemoteConfig cache files so an older online fetch
// (e.g. flipcard:0) can never override our bundled LocalDefaults.plist.
// Never touches Buon-v2.json or Documents/*_configs.json.
static void clearStaleRemoteConfigCache(void) {
    NSFileManager *fm = NSFileManager.defaultManager;
    NSURL *appSup = [fm URLForDirectory:NSApplicationSupportDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:NO error:nil];
    NSURL *caches = [fm URLForDirectory:NSCachesDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:NO error:nil];
    if (appSup) {
        for (NSString *sub in @[@"Google/RemoteConfig", @"Google/FirebaseRemoteConfig"]) {
            NSURL *dir = [appSup URLByAppendingPathComponent:sub];
            if (dir && [fm fileExistsAtPath:dir.path]) {
                [fm removeItemAtURL:dir error:nil];
            }
        }
    }
    if (caches) {
        NSArray<NSURL *> *items = [fm contentsOfDirectoryAtURL:caches includingPropertiesForKeys:nil options:0 error:nil];
        for (NSURL *item in items) {
            NSString *n = item.lastPathComponent;
            if ([n containsString:@"RemoteConfig"] || [n hasPrefix:@"RCN"] || [n hasPrefix:@"FIRRemoteConfig"]) {
                [fm removeItemAtURL:item error:nil];
            }
        }
    }
}
static int startUnity(int argc,char **argv) {
    clearStaleRemoteConfigCache();
    NSBundle *app = NSBundle.mainBundle;
    NSDictionary *defaults = [NSDictionary dictionaryWithContentsOfURL:[app URLForResource:@"LocalDefaults" withExtension:@"plist"]];
    if (!defaults.count) return 2;
    NSNotificationCenter *nc = NSNotificationCenter.defaultCenter;
    [nc addObserverForName:@"FIRAppReadyToConfigureSDKNotification" object:nil queue:nil usingBlock:^(NSNotification *n) {
        if (n.userInfo[@"FIRAppIsDefaultAppKey"] && ![n.userInfo[@"FIRAppIsDefaultAppKey"] boolValue]) return;
        note(@"Firebase initialized");
        loadDefaults(defaults);
    }];
    NSString *path = [app.privateFrameworksPath stringByAppendingPathComponent:@"UnityFramework.framework"];
    NSBundle *framework = [NSBundle bundleWithPath:path];
    if (![framework load]) { note(@"UnityFramework load failed"); return 3; }
    gUnityFramework = framework;
    Class entry = framework.principalClass ?: NSClassFromString(@"UnityFramework");
    if (![entry respondsToSelector:@selector(getInstance)]) { note(@"Missing Unity entry"); return 4; }
    id<UnityEntry> unity = [(Class<UnityEntry>)entry getInstance];
    if (!unity) return 5;
    [unity setExecuteHeader:&_mh_execute_header];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,2*NSEC_PER_SEC),dispatch_get_main_queue(),^{
        // Connectivity can change while Unity is already in a local game.
        // Keep the same offline address and RemoteConfig defaults after foreground/config refresh.
        [nc addObserverForName:UIApplicationDidBecomeActiveNotification object:nil
             queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *event) {
            if(activeWindow())localGameSettings(framework, defaults);
        }];
        [NSTimer scheduledTimerWithTimeInterval:0.5 repeats:YES block:^(NSTimer *timer) {
            installPanel();
            if(!activeWindow())return;
            localGameSettings(framework, defaults);
        }];
    });
    note(@"Launching original Unity player");
    [unity runUIApplicationMainWithArgc:argc argv:argv];
    return 0;
}
#endif
int main(int argc, char **argv) {
    @autoreleasepool {
        NSFileManager *fm = NSFileManager.defaultManager;
#if TARGET_OS_IOS
        NSURL *root = [fm URLForDirectory:NSApplicationSupportDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:YES error:nil];
        NSURL *docs = [fm URLForDirectory:NSDocumentDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:YES error:nil];
        NSURL *script = [NSBundle.mainBundle URLForResource:@"LocalEngine" withExtension:@"js"];
#else
        if (argc != 2) return 10;
        NSURL *root = [NSURL fileURLWithPath:fm.currentDirectoryPath isDirectory:YES], *docs = root;
        NSURL *script = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
#endif
        if (!root || !docs || !script) return 6;
        saveURL = [root URLByAppendingPathComponent:@"Buon-v2.json"];
        diagURL = [docs URLByAppendingPathComponent:@"Offline-status.txt"];
        [@"Local session v19.3 POKIHIHI (373)\n" writeToURL:diagURL atomically:YES encoding:NSUTF8StringEncoding error:nil];
#if TARGET_OS_IOS
        NSURL *cache=[NSBundle.mainBundle URLForResource:@"Boot151" withExtension:@"plist"];
        localCacheReady=cache && prepareTables([NSDictionary dictionaryWithContentsOfURL:cache],docs,NSUserDefaults.standardUserDefaults);
        note(localCacheReady ? @"Five local tables verified before Unity" : @"Tables unavailable, using login data");
#endif
        engine = [NSString stringWithContentsOfURL:script encoding:NSUTF8StringEncoding error:nil];
        if (!engine.length || !listenLocal(19011)) { note(@"Local startup failed"); return 7; }
#if TARGET_OS_IOS
        // openStore runs on connection or on the first Admin request.


        return startUnity(argc,argv);
#else
        dispatch_main();
#endif
    }
}
