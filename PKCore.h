#pragma once
#include <stddef.h>
#include <JavaScriptCore/JavaScript.h>
#ifdef __cplusplus
extern "C" {
#endif
/* Use a dedicated JS context on a serial queue. On success the JS global
   PukiwoCore exposes island, content and skills. Caller owns the context. */
int PKInstallCore(JSGlobalContextRef ctx, JSValueRef *exception);
#ifdef __cplusplus
}
#endif
