#include "PKCore.h"
#include <stdlib.h>
#include <string.h>

// Every client owns a context, which must be used on one thread.
static JSValueRef property(JSGlobalContextRef ctx,JSObjectRef obj,const char *name) {
    JSStringRef key=JSStringCreateWithUTF8CString(name);
    JSValueRef value=JSObjectGetProperty(ctx,obj,key,NULL);
    JSStringRelease(key);
    return value;
}
static JSObjectRef child(JSGlobalContextRef ctx,JSObjectRef obj,const char *key) {
    if (!obj) return NULL;
    JSValueRef val=property(ctx,obj,key);
    return val && JSValueIsObject(ctx,val) ? JSValueToObject(ctx,val,NULL) : NULL;
}
#define PK_EXPORT __attribute__((visibility("default")))
PK_EXPORT JSGlobalContextRef PKDuelCreate(void) {
    JSGlobalContextRef ctx=JSGlobalContextCreate(NULL);
    if(ctx && !PKInstallCore(ctx,NULL)) { JSGlobalContextRelease(ctx); return NULL; }
    return ctx;
}
PK_EXPORT void PKDuelClose(JSGlobalContextRef ctx) {
    if(ctx) JSGlobalContextRelease(ctx);
}
PK_EXPORT void PKDuelFree(char *buffer) { free(buffer); }

PK_EXPORT char *PKDuelCall(JSGlobalContextRef ctx,const char *op,const char *save,
                            int a,int b,int expected) {
    if(!ctx || !op || strlen(op)>12 || !save || strlen(save)>32768) return NULL;
    JSObjectRef core=child(ctx,JSContextGetGlobalObject(ctx),"PukiwoCore");
    JSObjectRef bridge=child(ctx,core,"unity");
    JSObjectRef run=child(ctx,bridge,"run");
    if (!run || !JSObjectIsFunction(ctx,run)) return NULL;
    JSStringRef name=JSStringCreateWithUTF8CString(op);
    JSStringRef data=JSStringCreateWithUTF8CString(save);
    if (!name || !data) {
        if (name) JSStringRelease(name);
        if (data) JSStringRelease(data);
        return NULL;
    }
    JSValueRef args[]={JSValueMakeString(ctx,name),JSValueMakeString(ctx,data),
        JSValueMakeNumber(ctx,a),JSValueMakeNumber(ctx,b),JSValueMakeNumber(ctx,expected)};
    JSValueRef exception=NULL;
    JSValueRef result=JSObjectCallAsFunction(ctx,run,bridge,5,args,&exception);
    JSStringRelease(name);
    JSStringRelease(data);
    if(!result || exception || !JSValueIsString(ctx,result)) return NULL;
    JSStringRef str=JSValueToStringCopy(ctx,result,NULL);
    if(!str)return NULL;
    size_t size=JSStringGetMaximumUTF8CStringSize(str);
    char *out=size<=1048576 ? malloc(size) : NULL;
    if(out && !JSStringGetUTF8CString(str,out,size)){free(out);out=NULL;}
    JSStringRelease(str);
    return out;
}
