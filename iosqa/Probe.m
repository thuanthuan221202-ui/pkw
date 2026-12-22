// iOS test target for the native code. The app's assets and player are not used.
#define main host_main
#import "../native151/Host.m"
#undef main

static BOOL ioPassed=NO;
static void fail(NSString *msg) {note([@"FAIL " stringByAppendingString:msg]);}
static void checkSocket(void) {
    int s=socket(AF_INET,SOCK_STREAM,0);
    if(s<0){fail(@"test socket");return;}
    struct sockaddr_in target={0};
    target.sin_len=sizeof(target);target.sin_family=AF_INET;
    target.sin_port=htons(19011);target.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
    struct timeval wait={10,0};
    setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,&wait,sizeof(wait));
    uint8_t input[]={128,0,4,0x61,0x62,0x63,0x64},output[7]={0};
    BOOL ok=connect(s,(struct sockaddr *)&target,sizeof(target))==0 &&
      sendAll(s,input,2) && sendAll(s,input+2,5) &&
      recv(s,output,sizeof(output),MSG_WAITALL)==sizeof(output) &&
      !memcmp(input,output,sizeof(input));
    close(s);
    if(!ok){fail(@"loopback");return;}
    dispatch_async(dispatch_get_main_queue(),^{ioPassed=YES;note(@"Device loopback and JavaScriptCore OK");});
}
@interface ProbeDelegate : UIResponder <UIApplicationDelegate>
@end
@implementation ProbeDelegate
@end
@interface ProbeScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@property(nonatomic,strong) PKLocalPanel *panel;
@end
@implementation ProbeScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window=[[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController=[UIViewController new];
    [self.window makeKeyAndVisible];
    NSURL *docs=[NSFileManager.defaultManager URLForDirectory:NSDocumentDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:YES error:nil];
    diagURL=[docs URLByAppendingPathComponent:@"status.txt"];
    saveURL=[docs URLByAppendingPathComponent:@"fixture.json"];
    note(@"iOS simulator scene started");
    NSUserDefaults *prefs=NSUserDefaults.standardUserDefaults;
    NSData *json=[@"[{\"id\":1}]" dataUsingEncoding:NSUTF8StringEncoding];
    NSDictionary *tables=@{@"pet":json,@"cam":json,@"avatar":json,@"fairyland":json,@"linhthu":json};
    NSURL *test=[docs URLByAppendingPathComponent:@"pet_configs.json"];
    if(prepareTables(@{},docs,prefs)||!prepareTables(tables,docs,prefs)||
       [prefs integerForKey:@"poki_reborn_version_camps"]!=3800||
       [prefs integerForKey:@"poki_reborn_version_linhthus"]!=15101||
       ![[NSData dataWithContentsOfURL:test] isEqualToData:json]){fail(@"table bootstrap");return;}
    [@"stale" writeToURL:test atomically:YES encoding:NSUTF8StringEncoding error:nil];
    if(!prepareTables(tables,docs,prefs)||![[NSData dataWithContentsOfURL:test] isEqualToData:json]){
        fail(@"table refresh");return;
    }
    note(@"Five tables, version preferences and stale cache refresh OK");
    engine=@"let counter=0;function pkCall(text){const m=JSON.parse(text);let events=[],state='',admin={};"
    "if(m.op==='open'){counter=m.state?JSON.parse(m.state).counter:17;}"
    "if(m.op==='frame'){events.push({payload:m.frame});}"
    "if(m.op==='panel'){if(m.request.method==='POST'){counter=m.request.value;state=JSON.stringify({counter});}"
    "admin={status:200,value:counter};}return JSON.stringify({ok:true,events,admin,delay:-1,state});}";
    if(!listenLocal(19011)){fail(@"listener");return;}
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{checkSocket();});
    [NSTimer scheduledTimerWithTimeInterval:0.5 repeats:YES block:^(NSTimer *t) {
        if(!ioPassed||!activeWindow())return;
        @synchronized(saveURL){if(current)return;}
        if(!self.panel){
            installPanel();
            BOOL found=NO;
            for(UIGestureRecognizer *rec in activeWindow().gestureRecognizers){
                if([rec isKindOfClass:UILongPressGestureRecognizer.class]){
                    UILongPressGestureRecognizer *press=(UILongPressGestureRecognizer *)rec;
                    if(press.numberOfTouchesRequired==2 && press.minimumPressDuration==1.25)found=YES;
                }
            }
            if(!found){[t invalidate];fail(@"gesture");return;}
            note(@"Two-finger recognizer OK");
            self.panel=[PKLocalPanel new];
            UINavigationController *nav=[[UINavigationController alloc] initWithRootViewController:self.panel];
            nav.modalPresentationStyle=UIModalPresentationFullScreen;
            [activeWindow().rootViewController presentViewController:nav animated:NO completion:nil];
            return;
        }
        NSString *title=self.panel.web.title;
        if([title isEqualToString:@"Bad"]){[t invalidate];fail(@"WebKit bridge or save");return;}
        if(![title isEqualToString:@"Good"])return;
        [t invalidate];
        NSDictionary *check=panelCall(@{@"method":@"GET"});
        if([check[@"value"] intValue]!=93){fail(@"save reload");return;}
        note(@"WebKit panel GET POST and fresh context reload OK");
        [self.panel closePanel];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC),dispatch_get_main_queue(),^{
            if(activeWindow().rootViewController.presentedViewController){fail(@"panel dismissal");return;}
            note(@"PASS simulator native host");
        });
    }];
}
@end
int main(int argc,char **argv) {
    @autoreleasepool { return UIApplicationMain(argc,argv,nil,NSStringFromClass(ProbeDelegate.class)); }
}
