#include "PKCore.h"
static const unsigned char source[] = {
#include "logic.inc"
};
int PKInstallCore(JSGlobalContextRef ctx, JSValueRef *exception) {
    if (exception) *exception = NULL;
    if (!ctx) return 0;
    JSStringRef script = JSStringCreateWithUTF8CString((const char *)source);
    if (!script) return 0;
    JSValueRef value = JSEvaluateScript(ctx, script, NULL, NULL, 1, exception);
    JSStringRelease(script);
    return value != NULL;
}
