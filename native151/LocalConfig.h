// Only the address and port of the application's offline GameStatic configuration.
// Uses the public IL2CPP C surface exported by the embedded UnityFramework.
#import <CoreFoundation/CoreFoundation.h>
static BOOL localGameSettings(NSBundle *framework) {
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
    BOOL ok=name && string_length(name)==9 && !memcmp(string_chars(name),local,sizeof(local)) && value==19011;
    if(!success && ok)note(@"Unity endpoint verified 127.0.0.1 port 19011");
    success=ok;
    return ok;
}
