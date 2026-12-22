// Configures offline GameStatic endpoint AND populates all local RemoteConfig static fields
// (SkillContent, EventConfig, ConfigUpStar, ConfigBonusAllPet, DataLandName, ContentHelpFlipCard,
// ContentHelpHeoVang, FetchDataComplete) so skills, events, UpgradeStar/DotPha UI, and flipcard
// work 100% offline on iOS even when Firebase remote fetch cannot complete.
#import <CoreFoundation/CoreFoundation.h>

static void *findManagedMethod(void **asms, size_t n,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    const char *ns, const char *clsName, const char *methodName, int argCount) {
    for (size_t i = 0; i < n; i++) {
        void *img = assembly_get_image(asms[i]);
        if (!img) continue;
        void *c = class_from_name(img, ns, clsName);
        if (!c) continue;
        void *m = class_get_method_from_name(c, methodName, argCount);
        if (m) return m;
    }
    return NULL;
}

static BOOL applyStaticConfigFields(void **asms, size_t n, void *cls, NSDictionary *defaults,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    void *(*class_from_type)(void *),
    const char *(*class_get_name)(void *),
    void *(*class_get_field_from_name)(void *, const char *),
    void *(*field_get_type)(void *),
    int (*type_get_type)(void *),
    void (*field_static_get_value)(void *, void *),
    void (*field_static_set_value)(void *, void *),
    void *(*field_get_object)(void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void *(*string_new)(const char *)) {
    static BOOL appliedOnce = NO;
    if (!defaults.count) return appliedOnce;
    // If already applied and SkillContent + EventConfig are still populated, skip redundant work.
    if (appliedOnce) {
        void *sf = class_get_field_from_name(cls, "SkillContent");
        void *ef = class_get_field_from_name(cls, "EventConfig");
        void *sv = NULL, *ev = NULL;
        if (sf) field_static_get_value(sf, &sv);
        if (ef) field_static_get_value(ef, &ev);
        if ((!sf || sv) && (!ef || ev)) return YES;
    }
    void *sfsFromJson = findManagedMethod(asms, n, assembly_get_image, class_from_name, class_get_method_from_name,
        "Sfs2X.Entities.Data", "SFSObject", "NewFromJsonData", 1);
    void *litToObj = findManagedMethod(asms, n, assembly_get_image, class_from_name, class_get_method_from_name,
        "SFSLitJson", "JsonMapper", "ToObject", 1);

    NSDictionary *map = @{
        @"SkillContent": @"skill",
        @"EventConfig": @"config_event",
        @"EventX2Exp": @"config_event_x2_exp",
        @"ConfigBonusAllPet": @"bonus_all_pet",
        @"DataLandName": @"fairyland_name",
        @"ConfigUpStar": @"config_up_star",
        @"ContentHelpFlipCard": @"flip_card_content_help",
        @"ContentHelpHeoVang": @"heo_vang_content_help",
    };
    int setCount = 0;
    for (NSString *fieldName in map) {
        NSString *key = map[fieldName];
        id val = defaults[key];
        if (![val isKindOfClass:NSString.class] || ![(NSString *)val length]) continue;
        void *f = class_get_field_from_name(cls, fieldName.UTF8String);
        if (!f) continue;
        void *ftype = field_get_type(f);
        if (!ftype) continue;
        int ft = type_get_type(ftype);
        void *str = string_new([(NSString *)val UTF8String]);
        if (!str) continue;
        void *managedVal = NULL;
        if (ft == 0x0e) {
            managedVal = str;
        } else if (ft == 0x12) {
            void *fcls = class_from_type(ftype);
            const char *cname = fcls ? class_get_name(fcls) : NULL;
            void *parseArgs[] = { str }, *perr = NULL;
            if (cname && strstr(cname, "SFSObject") && sfsFromJson) {
                managedVal = runtime_invoke(sfsFromJson, NULL, parseArgs, &perr);
                if (perr) managedVal = NULL;
            } else if (cname && strstr(cname, "JsonData") && litToObj) {
                managedVal = runtime_invoke(litToObj, NULL, parseArgs, &perr);
                if (perr) managedVal = NULL;
            }
        }
        if (!managedVal) continue;
        void *fobj = field_get_object(f, cls);
        void *setter = fobj ? class_get_method_from_name(object_get_class(fobj), "SetValue", 2) : NULL;
        if (setter) {
            void *args[] = { NULL, managedVal }, *err = NULL;
            runtime_invoke(setter, fobj, args, &err);
            if (!err) setCount++;
        }
    }
    NSDictionary *boolMap = @{
        @"ShowAvatarInLeaderboard": @"allow_show_avatar_in_leaderboard",
        @"AllowShowBossIconInMap": @"allow_show_boss_icon_inmap",
        @"ShowPetInLeaderboard": @"allow_show_pet_in_leaderboard",
    };
    for (NSString *fieldName in boolMap) {
        id val = defaults[boolMap[fieldName]];
        if (![val isKindOfClass:NSString.class]) continue;
        void *f = class_get_field_from_name(cls, fieldName.UTF8String);
        if (!f) continue;
        if (type_get_type(field_get_type(f)) == 0x02) {
            uint8_t b = [[(NSString *)val lowercaseString] isEqualToString:@"true"] ? 1 : 0;
            field_static_set_value(f, &b);
        }
    }
    void *doneField = class_get_field_from_name(cls, "FetchDataComplete");
    if (doneField && type_get_type(field_get_type(doneField)) == 0x02) {
        uint8_t yes = 1;
        field_static_set_value(doneField, &yes);
    }
    if (setCount > 0) {
        if (!appliedOnce) {
            note([NSString stringWithFormat:@"Offline GameStatic configs applied (%d/%lu)", setCount, (unsigned long)map.count]);
        }
        appliedOnce = YES;
    }
    return appliedOnce;
}

static BOOL localGameSettings(NSBundle *framework, NSDictionary *defaults) {
    static int tries, success;
    tries++;
    CFBundleRef lib = CFBundleGetBundleWithIdentifier((__bridge CFStringRef)framework.bundleIdentifier);
    if (!lib) { if(tries==3)note(@"Unity bundle not ready");return NO; }
#define API(ret,fn,signature) ret (*fn)signature = (ret (*)signature)CFBundleGetFunctionPointerForName(lib,CFSTR("il2cpp_" #fn)); if (!fn) { if(tries==3)note(@"Unity API unavailable");return NO; }
    API(void *,thread_current,(void))
    API(void *,domain_get,(void))
    API(void **,domain_get_assemblies,(void *,size_t *))
    API(void *,assembly_get_image,(void *))
    API(const char *,image_get_name,(void *))
    API(void *,class_from_name,(void *,const char *,const char *))
    API(void *,class_from_type,(void *))
    API(const char *,class_get_name,(void *))
    API(void *,class_get_field_from_name,(void *,const char *))
    API(unsigned,field_get_flags,(void *))
    API(void *,field_get_type,(void *))
    API(int,type_get_type,(void *))
    API(void,field_static_get_value,(void *,void *))
    API(void,field_static_set_value,(void *,void *))
    API(void *,field_get_object,(void *,void *))
    API(void *,object_get_class,(void *))
    API(void *,class_get_method_from_name,(void *,const char *,int))
    API(void *,runtime_invoke,(void *,void *,void **,void **))
    API(void *,string_new,(const char *))
    API(int32_t,string_length,(void *))
    API(const uint16_t *,string_chars,(void *))
#undef API
    if (!thread_current())return NO;
    void *domain=domain_get();
    if(!domain)return NO;
    size_t n=0;
    void **asms=domain_get_assemblies(domain,&n);
    if (!asms || !n || n>4096)return NO;
    void *cls=NULL;
    for (size_t i=0;i<n;i++) {
        void *image=assembly_get_image(asms[i]);
        if(!image)continue;
        const char *file=image_get_name(image);
        if(!file || strcmp(file,"Assembly-CSharp.dll"))continue;
        cls=class_from_name(image,"","GameStatic");
        if(cls)break;
    }
    if(!cls){if(tries==3)note(@"Game config class unavailable");return NO;}
    void *host=class_get_field_from_name(cls,"IP");
    void *port=class_get_field_from_name(cls,"Port");
    if(!host || !port || (field_get_flags(host)&0x70)!=0x10 || (field_get_flags(port)&0x70)!=0x10 ||
       type_get_type(field_get_type(host))!=0x0e || type_get_type(field_get_type(port))!=0x08) {
        if(tries==3)note(@"Game config schema mismatch");
        return NO;
    }
    static const uint16_t local[]={'1','2','7','.','0','.','0','.','1'};
    void *name=NULL; int32_t value=0;
    field_static_get_value(host,&name);
    field_static_get_value(port,&value);
    if(!name || string_length(name)!=9 || memcmp(string_chars(name),local,sizeof(local)) || value!=19011){
        if (!success && tries<=3)note(@"Selecting offline game endpoint");
        void *property=field_get_object(host,cls);
        void *setter=property?class_get_method_from_name(object_get_class(property),"SetValue",2):NULL;
        if (!setter){if(tries==3)note(@"Missing managed field setter");return NO;}
        void *ip=string_new("127.0.0.1");
        if(!ip)return NO;
        int32_t p=19011;
        void *args[]={NULL,ip},*error=NULL;
        runtime_invoke(setter,property,args,&error);
        if(error){if(tries==3)note(@"Endpoint assignment rejected");return NO;}
        field_static_set_value(port,&p);
        field_static_get_value(host,&name);
        field_static_get_value(port,&value);
    }
    applyStaticConfigFields(asms, n, cls, defaults,
        assembly_get_image, class_from_name, class_from_type, class_get_name,
        class_get_field_from_name, field_get_type, type_get_type,
        field_static_get_value, field_static_set_value,
        field_get_object, object_get_class, class_get_method_from_name, runtime_invoke, string_new);
    BOOL ok=name && string_length(name)==9 && !memcmp(string_chars(name),local,sizeof(local)) && value==19011;
    if(!success && ok)note(@"Unity endpoint verified 127.0.0.1 port 19011");
    success=ok;
    return ok;
}
