#include <stdio.h>
#include "PKCore.h"
static const unsigned char tests[] = {
#include "tests.inc"
};
int main(void) {
    JSGlobalContextRef ctx = JSGlobalContextCreate(NULL);
    JSValueRef error = NULL;
    int ok = PKInstallCore(ctx, &error);
    if (ok) {
        JSStringRef script = JSStringCreateWithUTF8CString((const char *)tests);
        JSValueRef result = JSEvaluateScript(ctx, script, NULL, NULL, 1, &error);
        JSStringRelease(script);
        ok = result && !error && JSValueIsBoolean(ctx,result) && JSValueToBoolean(ctx,result);
    }
    if (error) {
        JSStringRef message = JSValueToStringCopy(ctx,error,NULL);
        if (message) {
            char buf[1024] = {0};
            JSStringGetUTF8CString(message,buf,sizeof(buf));
            fprintf(stderr,"%s\n",buf);
            JSStringRelease(message);
        }
    }
    JSGlobalContextRelease(ctx);
    if (ok) puts("JavaScriptCore tests OK");
    return ok ? 0 : 1;
}
