// Configures offline GameStatic endpoint, populates all local RemoteConfig static fields
// (SkillContent, EventConfig, ConfigUpStar, ConfigBonusAllPet, DataLandName, ContentHelpFlipCard,
// ContentHelpHeoVang, FetchDataComplete), unlocks unlimited Arena support cards on iOS (matching PC
// Client-XL limitCard=5000000), and exposes in-session Home refresh on profile switch.
#import <CoreFoundation/CoreFoundation.h>

static void *findManagedClass(void **asms, size_t n,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    const char *ns, const char *clsName) {
    for (size_t i = 0; i < n; i++) {
        void *img = assembly_get_image(asms[i]);
        if (!img) continue;
        void *c = class_from_name(img, ns, clsName);
        if (c) return c;
    }
    return NULL;
}

// Find a non-generic method on `cls` with exact name, 1 parameter of `paramTypeEnum`,
// and optional required return type enum (-1 = any non-generic-var return).
static void *findSingleParamMethod(void *cls, const char *name, int paramTypeEnum, int retTypeEnum,
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    void *(*method_get_return_type)(void *),
    int (*type_get_type)(void *)) {
    if (!cls || !class_get_methods || !method_get_name || !method_get_param_count || !method_get_param) return NULL;
    void *iter = NULL;
    void *m = NULL;
    while ((m = class_get_methods(cls, &iter)) != NULL) {
        const char *mn = method_get_name(m);
        if (!mn || strcmp(mn, name) != 0) continue;
        if (method_get_param_count(m) != 1) continue;
        void *p0 = method_get_param(m, 0);
        if (!p0 || type_get_type(p0) != paramTypeEnum) continue;
        if (method_get_return_type) {
            void *rt = method_get_return_type(m);
            int rtt = rt ? type_get_type(rt) : 0;
            // Skip generic method/class type parameters (VAR=0x13, MVAR=0x1e)
            if (rtt == 0x13 || rtt == 0x1e) continue;
            if (retTypeEnum >= 0 && rtt != retTypeEnum) continue;
        }
        return m;
    }
    return NULL;
}

static void *findTwoParamMethod(void *cls, const char *name, int p0Type, int p1Type,
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    int (*type_get_type)(void *)) {
    if (!cls || !class_get_methods) return NULL;
    void *iter = NULL;
    void *m = NULL;
    while ((m = class_get_methods(cls, &iter)) != NULL) {
        const char *mn = method_get_name(m);
        if (!mn || strcmp(mn, name) != 0) continue;
        if (method_get_param_count(m) != 2) continue;
        void *a0 = method_get_param(m, 0);
        void *a1 = method_get_param(m, 1);
        if (!a0 || !a1) continue;
        if (p0Type >= 0 && type_get_type(a0) != p0Type) continue;
        if (p1Type >= 0 && type_get_type(a1) != p1Type) continue;
        return m;
    }
    return NULL;
}

static BOOL setStaticManagedField(void *cls, void *f, void *managedVal,
    void *(*field_get_object)(void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void (*field_static_set_value)(void *, void *)) {
    void *fobj = field_get_object(f, cls);
    void *setter = fobj ? class_get_method_from_name(object_get_class(fobj), "SetValue", 2) : NULL;
    if (setter) {
        void *args[] = { NULL, managedVal }, *err = NULL;
        runtime_invoke(setter, fobj, args, &err);
        if (!err) return YES;
    }
    if (field_static_set_value) {
        field_static_set_value(f, managedVal);
        return YES;
    }
    return NO;
}

static void *buildManagedDictionaryFromJson(void *dictCls, NSString *jsonStr,
    void (*runtime_class_init)(void *),
    void *(*object_new)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    int (*type_get_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void *(*string_new)(const char *)) {
    if (!dictCls || !object_new || !jsonStr.length) return NULL;
    id parsed = [NSJSONSerialization JSONObjectWithData:[jsonStr dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if (![parsed isKindOfClass:NSDictionary.class]) return NULL;
    if (runtime_class_init) runtime_class_init(dictCls);
    void *ctor = class_get_method_from_name(dictCls, ".ctor", 0);
    void *addM = findTwoParamMethod(dictCls, "Add", 0x0e, -1, class_get_methods, method_get_name,
        method_get_param_count, method_get_param, type_get_type);
    if (!ctor || !addM) return NULL;
    int valType = type_get_type(method_get_param(addM, 1));
    void *inst = object_new(dictCls);
    if (!inst) return NULL;
    void *cerr = NULL;
    runtime_invoke(ctor, inst, NULL, &cerr);
    if (cerr) return NULL;
    NSDictionary *dict = (NSDictionary *)parsed;
    for (id rawKey in dict) {
        NSString *ks = [rawKey isKindOfClass:NSString.class] ? rawKey : [rawKey description];
        id rv = dict[rawKey];
        void *mk = string_new(ks.UTF8String);
        if (!mk) continue;
        void *aerr = NULL;
        if (valType == 0x0e) {
            NSString *vs = [rv isKindOfClass:NSString.class] ? rv : [rv description];
            void *mv = string_new(vs.UTF8String);
            if (!mv) continue;
            void *args[] = { mk, mv };
            runtime_invoke(addM, inst, args, &aerr);
        } else if (valType == 0x08) {
            int32_t iv = [rv respondsToSelector:@selector(intValue)] ? [rv intValue] : 0;
            void *args[] = { mk, &iv };
            runtime_invoke(addM, inst, args, &aerr);
        } else if (valType == 0x02) {
            uint8_t bv = [rv respondsToSelector:@selector(boolValue)] ? ([rv boolValue] ? 1 : 0) : 0;
            void *args[] = { mk, &bv };
            runtime_invoke(addM, inst, args, &aerr);
        } else if (valType == 0x1c) {
            NSString *vs = [rv isKindOfClass:NSString.class] ? rv : [rv description];
            void *mv = string_new(vs.UTF8String);
            if (!mv) continue;
            void *args[] = { mk, mv };
            runtime_invoke(addM, inst, args, &aerr);
        }
    }
    return inst;
}

static BOOL applyStaticConfigFields(void **asms, size_t n, void *cls, NSDictionary *defaults,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    void *(*class_from_type)(void *),
    const char *(*class_get_name)(void *),
    void (*runtime_class_init)(void *),
    void *(*object_new)(void *),
    void *(*type_get_object)(void *),
    void *(*class_get_field_from_name)(void *, const char *),
    void *(*field_get_type)(void *),
    int (*type_get_type)(void *),
    void (*field_static_get_value)(void *, void *),
    void (*field_static_set_value)(void *, void *),
    void *(*field_get_object)(void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    void *(*method_get_return_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void *(*string_new)(const char *)) {
    static BOOL loggedOnce = NO;
    if (!defaults.count) return NO;
    // Skip redundant work if both SkillContent and EventConfig are already populated.
    if (loggedOnce) {
        void *sf = class_get_field_from_name(cls, "SkillContent");
        void *ef = class_get_field_from_name(cls, "EventConfig");
        void *sv = NULL, *ev = NULL;
        if (sf) field_static_get_value(sf, &sv);
        if (ef) field_static_get_value(ef, &ev);
        if ((!sf || sv) && (!ef || ev)) return YES;
    }

    void *sfsCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "Sfs2X.Entities.Data", "SFSObject");
    if (sfsCls && runtime_class_init) runtime_class_init(sfsCls);
    void *sfsFromJson = findSingleParamMethod(sfsCls, "NewFromJsonData", 0x0e, 0x12,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
    if (!sfsFromJson && sfsCls) sfsFromJson = class_get_method_from_name(sfsCls, "NewFromJsonData", 1);

    void *litCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "SFSLitJson", "JsonMapper");
    if (!litCls) litCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "LitJson", "JsonMapper");
    if (litCls && runtime_class_init) runtime_class_init(litCls);
    // CRITICAL: JsonMapper has ToObject(JsonReader), ToObject(TextReader), ToObject(string), and generic ToObject<T>(string).
    // findSingleParamMethod(..., 0x0e, 0x12) selects the EXACT non-generic JsonData ToObject(string) overload!
    void *litToObj = findSingleParamMethod(litCls, "ToObject", 0x0e, 0x12,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);

    void *juCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "JsonUtility");
    if (juCls && runtime_class_init) runtime_class_init(juCls);
    void *juFromJson = findTwoParamMethod(juCls, "FromJson", 0x0e, 0x12,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, type_get_type);

    // MiniJSON.Json.Deserialize(string) returns a true managed Dictionary<string, object> with real nested
    // Dictionary<string, object>, List<object>, Int64, Double, Boolean, String values (needed by ConfigUpStar["requires"]!).
    void *miniCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "MiniJSON", "Json");
    if (miniCls && runtime_class_init) runtime_class_init(miniCls);
    void *miniDeserialize = findSingleParamMethod(miniCls, "Deserialize", 0x0e, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);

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
    NSMutableArray *diag = [NSMutableArray array];
    for (NSString *fieldName in map) {
        NSString *key = map[fieldName];
        id val = defaults[key];
        if (![val isKindOfClass:NSString.class] || ![(NSString *)val length]) continue;
        void *f = class_get_field_from_name(cls, fieldName.UTF8String);
        if (!f) { [diag addObject:[NSString stringWithFormat:@"%@:nofield", fieldName]]; continue; }
        void *ftype = field_get_type(f);
        if (!ftype) continue;
        int ft = type_get_type(ftype);
        void *fcls = class_from_type ? class_from_type(ftype) : NULL;
        const char *cname = fcls ? class_get_name(fcls) : "?";
        void *str = string_new([(NSString *)val UTF8String]);
        if (!str) continue;
        void *managedVal = NULL;
        if (ft == 0x0e) {
            managedVal = str;
        } else if (ft == 0x12) {
            void *parseArgs[] = { str }, *perr = NULL;
            if (cname && strstr(cname, "SFSObject") && sfsFromJson) {
                managedVal = runtime_invoke(sfsFromJson, NULL, parseArgs, &perr);
                if (perr) managedVal = NULL;
            } else if (cname && strstr(cname, "JsonData") && litToObj) {
                managedVal = runtime_invoke(litToObj, NULL, parseArgs, &perr);
                if (perr) managedVal = NULL;
            } else if (juFromJson && type_get_object) {
                void *tobj = type_get_object(ftype);
                if (tobj) {
                    void *jargs[] = { str, tobj };
                    managedVal = runtime_invoke(juFromJson, NULL, jargs, &perr);
                    if (perr) managedVal = NULL;
                }
            }
        } else if (ft == 0x15) {
            void *addM = fcls ? findTwoParamMethod(fcls, "Add", 0x0e, -1, class_get_methods, method_get_name,
                method_get_param_count, method_get_param, type_get_type) : NULL;
            int valType = addM ? type_get_type(method_get_param(addM, 1)) : -1;
            if (valType == 0x1c && miniDeserialize) {
                void *margs[] = { str }, *merr = NULL;
                managedVal = runtime_invoke(miniDeserialize, NULL, margs, &merr);
                if (merr) managedVal = NULL;
                if (managedVal) cname = "MiniJSON";
            }
            if (!managedVal) {
                managedVal = buildManagedDictionaryFromJson(fcls, (NSString *)val,
                    runtime_class_init, object_new, class_get_method_from_name, class_get_methods,
                    method_get_name, method_get_param_count, method_get_param, type_get_type,
                    runtime_invoke, string_new);
            }
        }
        BOOL ok = NO;
        if (managedVal) {
            ok = setStaticManagedField(cls, f, managedVal, field_get_object, object_get_class,
                class_get_method_from_name, runtime_invoke, field_static_set_value);
            if (ok) setCount++;
        }
        [diag addObject:[NSString stringWithFormat:@"%@:%x:%s:%d", fieldName, ft, cname ? cname : "?", ok ? 1 : 0]];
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
    if (!loggedOnce) {
        note([NSString stringWithFormat:@"Offline GameStatic configs applied (%d/%lu) [%@]",
            setCount, (unsigned long)map.count, [diag componentsJoinedByString:@", "]]);
        loggedOnce = YES;
    }
    return setCount >= (int)map.count;
}

// Match PC Client-XL patch (0x3594e1: limitCard = 5000000): unlock unlimited per-match uses on
// Arena support cards WITHOUT touching CardManager.allowCardSupportInTurn (so Unity's native
// 1-support-card-per-turn rule stays intact on every turn!).
// Returns: >0 = number of support cards patched this tick, 0 = support cards seen & already unlocked, -1 = not found yet.
static int32_t unlockArenaBuffCards(void **asms, size_t n,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    void *(*class_get_type)(void *),
    void *(*type_get_object)(void *),
    void *(*class_get_field_from_name)(void *, const char *),
    void *(*field_get_type)(void *),
    int (*type_get_type)(void *),
    void (*field_get_value)(void *, void *, void *),
    void (*field_set_value)(void *, void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    void *(*method_get_return_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    int32_t (*string_length)(void *),
    void *(*object_unbox)(void *)) {
    static BOOL unlockedLogged = NO;
    if (!class_get_type || !type_get_object || !field_get_value || !field_set_value || !object_unbox) return -1;
    void *uObjCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Object");
    void *cardCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "", "Card");
    if (!uObjCls || !cardCls) return -1;

    void *findObjs = findSingleParamMethod(uObjCls, "FindObjectsOfType", 0x12, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
    if (!findObjs) return -1;

    void *cardTypeObj = type_get_object(class_get_type(cardCls));
    if (!cardTypeObj) return -1;
    void *fargs[] = { cardTypeObj }, *ferr = NULL;
    void *arr = runtime_invoke(findObjs, NULL, fargs, &ferr);
    if (ferr || !arr) return -1;

    void *sysArrCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "System", "Array");
    void *arrCls = sysArrCls ? sysArrCls : object_get_class(arr);
    void *getLen = arrCls ? class_get_method_from_name(arrCls, "get_Length", 0) : NULL;
    void *getVal = arrCls ? findSingleParamMethod(arrCls, "GetValue", 0x08, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type) : NULL;
    if (!getLen || !getVal) return -1;

    void *lerr = NULL;
    void *lenBox = runtime_invoke(getLen, arr, NULL, &lerr);
    if (lerr || !lenBox) return -1;
    int32_t count = *(int32_t *)object_unbox(lenBox);
    if (count <= 0 || count > 64) return -1;

    void *fLimit = class_get_field_from_name(cardCls, "limitCard");
    void *fSlotKey = class_get_field_from_name(cardCls, "SlotKey");
    void *fMana = class_get_field_from_name(cardCls, "ManaCost");
    void *fAngry = class_get_field_from_name(cardCls, "AngryCost");
    void *fFusion = class_get_field_from_name(cardCls, "FusionId");
    if (!fLimit || type_get_type(field_get_type(fLimit)) != 0x08) return -1;

    int32_t patched = 0;
    int32_t supportSeen = 0;
    for (int32_t i = 0; i < count; i++) {
        void *gargs[] = { &i }, *gerr = NULL;
        void *card = runtime_invoke(getVal, arr, gargs, &gerr);
        if (gerr || !card) continue;
        int32_t lim = 0, mana = 0, angry = 0, fusion = 0;
        field_get_value(card, fLimit, &lim);
        if (fMana && type_get_type(field_get_type(fMana)) == 0x08) field_get_value(card, fMana, &mana);
        if (fAngry && type_get_type(field_get_type(fAngry)) == 0x08) field_get_value(card, fAngry, &angry);
        if (fFusion && type_get_type(field_get_type(fFusion)) == 0x08) field_get_value(card, fFusion, &fusion);
        BOOL hasSlot = NO;
        if (fSlotKey && type_get_type(field_get_type(fSlotKey)) == 0x0e) {
            void *sk = NULL;
            field_get_value(card, fSlotKey, &sk);
            hasSlot = sk && string_length(sk) > 0;
        }
        BOOL isSupport = (mana == 0 && angry == 0 && fusion == 0) || hasSlot;
        if (isSupport) {
            supportSeen++;
            if (lim < 5000000) {
                int32_t big = 5000000;
                field_set_value(card, fLimit, &big);
                patched++;
            }
        }
    }
    if (patched > 0 && !unlockedLogged) {
        note([NSString stringWithFormat:@"Arena support cards unlocked (%d cards -> 5000000, 1/turn intact)", patched]);
        unlockedLogged = YES;
    }
    return supportSeen > 0 ? patched : -1;
}

// Re-enable the native Surrender button ("ButtonSur" / btnSurrender) in Arena PVP.
// level2 attaches GameMainBoss (subclass of GameMain) whose Start() hides ButtonSur in ArenaPVP
// even though OnSurrender_Editor & server Surrender work natively.
// Uses direct scene-graph lookup (ButtonChat -> SafeArea -> ButtonSur) and gated fallback only on battle entry.
static BOOL enableArenaSurrenderButton(void **asms, size_t n, BOOL allowSlowFallback,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    const char *(*class_get_name)(void *),
    void *(*class_get_parent)(void *),
    void *(*class_get_type)(void *),
    void *(*type_get_object)(void *),
    void *(*class_get_field_from_name)(void *, const char *),
    int (*type_get_type)(void *),
    void (*field_get_value)(void *, void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    void *(*method_get_return_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void *(*string_new)(const char *),
    void *(*object_unbox)(void *)) {
    static void *lastLoggedGo = NULL;
    if (!object_unbox) return NO;
    void *goCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "GameObject");
    void *compCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Component");
    void *tfCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Transform");
    if (!goCls) return NO;

    void *getGameObj = compCls ? class_get_method_from_name(compCls, "get_gameObject", 0) : NULL;
    void *getActiveSelf = class_get_method_from_name(goCls, "get_activeSelf", 0);
    void *setActive = class_get_method_from_name(goCls, "SetActive", 1);
    if (!getActiveSelf || !setActive) return NO;

    // Route 1: Direct scene-graph lookup via active sibling "ButtonChat" -> parent ("SafeArea") -> Find("ButtonSur").
    if (tfCls && getGameObj && string_new) {
        void *goFind = findSingleParamMethod(goCls, "Find", 0x0e, -1,
            class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
        void *goGetTf = class_get_method_from_name(goCls, "get_transform", 0);
        void *tfGetParent = class_get_method_from_name(tfCls, "get_parent", 0);
        void *tfFind = findSingleParamMethod(tfCls, "Find", 0x0e, -1,
            class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
        if (goFind && goGetTf && tfGetParent && tfFind) {
            void *chatName = string_new("ButtonChat");
            void *fargs[] = { chatName }, *ferr = NULL;
            void *chatGo = chatName ? runtime_invoke(goFind, NULL, fargs, &ferr) : NULL;
            if (!ferr && chatGo) {
                void *terr = NULL;
                void *chatTf = runtime_invoke(goGetTf, chatGo, NULL, &terr);
                void *perr = NULL;
                void *parentTf = (!terr && chatTf) ? runtime_invoke(tfGetParent, chatTf, NULL, &perr) : NULL;
                if (!perr && parentTf) {
                    void *surName = string_new("ButtonSur");
                    void *sfargs[] = { surName }, *sferr = NULL;
                    void *surTf = surName ? runtime_invoke(tfFind, parentTf, sfargs, &sferr) : NULL;
                    if (!sferr && surTf) {
                        void *gerr = NULL;
                        void *surGo = runtime_invoke(getGameObj, surTf, NULL, &gerr);
                        if (!gerr && surGo) {
                            void *aerr = NULL;
                            void *abox = runtime_invoke(getActiveSelf, surGo, NULL, &aerr);
                            if (!aerr && abox && !(*(uint8_t *)object_unbox(abox))) {
                                uint8_t yes = 1;
                                void *sargs[] = { &yes }, *serr = NULL;
                                runtime_invoke(setActive, surGo, sargs, &serr);
                                if (!serr && surGo != lastLoggedGo) {
                                    note(@"Arena surrender button enabled (ButtonSur)");
                                    lastLoggedGo = surGo;
                                }
                            }
                            return YES;
                        }
                    }
                }
            }
        }
    }

    if (!allowSlowFallback) return NO;

    // Route 2: Gated fallback via FindObjectsOfType ONLY on initial battle scene ticks (never polled in Lobby!).
    if (!class_get_type || !type_get_object || !field_get_value) return NO;
    void *uObjCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Object");
    if (!uObjCls) return NO;
    void *findObjs = findSingleParamMethod(uObjCls, "FindObjectsOfType", 0x12, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
    if (!findObjs) return NO;

    void *sysArrCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "System", "Array");
    const char *classNames[] = { "GameMainBoss", "GameMain", "ServerGameLogic" };
    for (int ci = 0; ci < 3; ci++) {
        void *targetCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "", classNames[ci]);
        if (!targetCls) continue;
        void *fBtn = NULL;
        for (void *walk = targetCls; walk && !fBtn; walk = class_get_parent ? class_get_parent(walk) : NULL) {
            fBtn = class_get_field_from_name(walk, "btnSurrender");
        }
        if (!fBtn) continue;

        void *typeObj = type_get_object(class_get_type(targetCls));
        if (!typeObj) continue;
        void *fargs[] = { typeObj }, *ferr = NULL;
        void *arr = runtime_invoke(findObjs, NULL, fargs, &ferr);
        if (ferr || !arr) continue;

        void *arrCls = sysArrCls ? sysArrCls : object_get_class(arr);
        void *getLen = arrCls ? class_get_method_from_name(arrCls, "get_Length", 0) : NULL;
        void *getVal = arrCls ? findSingleParamMethod(arrCls, "GetValue", 0x08, -1,
            class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type) : NULL;
        if (!getLen || !getVal) continue;

        void *lerr = NULL;
        void *lenBox = runtime_invoke(getLen, arr, NULL, &lerr);
        if (lerr || !lenBox) continue;
        int32_t count = *(int32_t *)object_unbox(lenBox);
        if (count <= 0 || count > 16) continue;

        for (int32_t i = 0; i < count; i++) {
            void *gargs[] = { &i }, *gerr = NULL;
            void *inst = runtime_invoke(getVal, arr, gargs, &gerr);
            if (gerr || !inst) continue;
            void *btnObj = NULL;
            field_get_value(inst, fBtn, &btnObj);
            if (!btnObj) continue;
            void *go = NULL;
            void *bcls = object_get_class(btnObj);
            const char *bname = bcls ? class_get_name(bcls) : NULL;
            if (bcls == goCls || (bname && strcmp(bname, "GameObject") == 0)) {
                go = btnObj;
            } else if (getGameObj) {
                void *oerr = NULL;
                go = runtime_invoke(getGameObj, btnObj, NULL, &oerr);
                if (oerr) go = NULL;
            }
            if (!go) continue;
            void *aerr = NULL;
            void *abox = runtime_invoke(getActiveSelf, go, NULL, &aerr);
            if (aerr || !abox) continue;
            uint8_t active = *(uint8_t *)object_unbox(abox);
            if (!active) {
                uint8_t yes = 1;
                void *sargs[] = { &yes }, *serr = NULL;
                runtime_invoke(setActive, go, sargs, &serr);
                if (!serr && go != lastLoggedGo) {
                    note([NSString stringWithFormat:@"Arena surrender button enabled (%s.btnSurrender)", classNames[ci]]);
                    lastLoggedGo = go;
                }
            }
            return YES;
        }
    }
    return NO;
}

// Main thread only. Reuse the typed offline login payload and refresh the existing Home scene.
static BOOL loadProfile(NSBundle *framework,NSString *wire,NSString *previousWire,BOOL reload) {
    if(!NSThread.isMainThread || !wire.length)return NO;


    if (!framework) return NO;
    CFBundleRef lib = CFBundleGetBundleWithIdentifier((__bridge CFStringRef)framework.bundleIdentifier);
    if (!lib) return NO;
#define API(ret,fn,signature) ret (*fn)signature = (ret (*)signature)CFBundleGetFunctionPointerForName(lib,CFSTR("il2cpp_" #fn)); if (!fn){note(@"Profile API unavailable " @#fn); return NO;}
    API(void *,thread_current,(void))
    API(void *,domain_get,(void))
    API(void **,domain_get_assemblies,(void *,size_t *))
    API(void *,assembly_get_image,(void *))
    API(void *,class_from_name,(void *,const char *,const char *))
    API(void *,class_get_methods,(void *,void **))
    API(const char *,method_get_name,(void *))
    API(uint32_t,method_get_param_count,(void *))
    API(void *,method_get_param,(void *,uint32_t))
    API(void *,method_get_return_type,(void *))
    API(int,type_get_type,(void *))
    API(void *,runtime_invoke,(void *,void *,void **,void **))
    API(void *,class_get_method_from_name,(void *,const char *,int))
    API(void *,class_get_type,(void *))
    API(void *,type_get_object,(void *))
    API(void *,class_from_type,(void *))
    API(const char *,class_get_name,(void *))
    API(void *,object_get_class,(void *))
    API(void *,object_new,(void *))
    API(void *,object_unbox,(void *))
    API(void *,string_new,(const char *))
    API(uintptr_t,array_length,(void *))
#undef API
    if (!thread_current()) return NO;
    void *domain = domain_get();
    if (!domain) return NO;
    size_t n = 0;
    void **asms = domain_get_assemblies(domain, &n);
    if (!asms || !n || n > 4096) return NO;
    void *smCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine.SceneManagement", "SceneManager");
#define CLS(ns,cl) findManagedClass(asms,n,assembly_get_image,class_from_name,ns,cl)
    void *home=CLS("","HomeController"),*obj=CLS("UnityEngine","Object"),*ui=CLS("","UserInfo");
    void *conv=CLS("System","Convert"),*ba=CLS("Sfs2X.Util","ByteArray"),*sfs=CLS("Sfs2X.Entities.Data","SFSObject");
    void *scene=CLS("UnityEngine.SceneManagement","Scene");
#undef CLS
    if(!smCls||!scene||!home||!obj||!ui||!ba||!conv||!sfs){note(@"Profile classes unavailable");return NO;}
#define METHOD(c,m,t) findSingleParamMethod(c,m,t,-1,class_get_methods,method_get_name,method_get_param_count,method_get_param,method_get_return_type,type_get_type)
    void *find=METHOD(obj,"FindObjectsOfType",0x12),*decode=METHOD(conv,"FromBase64String",0x0e);
    void *ctor=METHOD(ba,".ctor",0x1d),*load=METHOD(smCls,"LoadScene",0x0e);
#undef METHOD
    void *binary=class_get_method_from_name(sfs,"NewFromBinaryData",1);
    void *parse=class_get_method_from_name(ui,"ParseData",1);
    void *active=class_get_method_from_name(smCls,"GetActiveScene",0);
    void *getName=class_get_method_from_name(scene,"get_name",0);
    if(!find||!decode||!ctor||!binary||!parse||!active||!getName){note(@"Home API missing");return NO;}
    void *parseArg=class_from_type(method_get_param(parse,0));
    if(!parseArg|| (parseArg!=sfs && strcmp(class_get_name(parseArg),"ISFSObject")) ||
       class_from_type(method_get_param(binary,0))!=ba || class_from_type(method_get_param(ctor,0))!=class_from_type(method_get_return_type(decode))){note(@"Profile type mismatch");return NO;}
    void *async=NULL,*it=NULL,*m;
    while((m=class_get_methods(smCls,&it))){
        if(strcmp(method_get_name(m),"LoadSceneAsync")||method_get_param_count(m)!=2||
           type_get_type(method_get_param(m,0))!=0x0e)continue;
        void *mode=class_from_type(method_get_param(m,1));
        if(mode&&!strcmp(class_get_name(mode),"LoadSceneMode")){async=m;break;}
    }
    if(!async&&!load){note(@"Scene loader missing");return NO;}
    void *err=NULL,*findArgs[]={type_get_object(class_get_type(home))};
    if(!findArgs[0])return NO;
    void *homes=runtime_invoke(find,NULL,findArgs,&err);
    if(err||!homes||!array_length(homes)){note(@"Profile needs Home");return NO;}
    void *box=runtime_invoke(active,NULL,NULL,&err);
    if(err||!box||object_get_class(box)!=scene)return NO;
    // Unity iOS includes LoadScene(string), not the overload with a build index.
    void *sceneName=runtime_invoke(getName,object_unbox(box),NULL,&err);
    if(err||!sceneName||type_get_type(method_get_return_type(getName))!=0x0e){
        note(@"Home scene unavailable");return NO;
    }
    int32_t mode=0;
    void *(^unpack)(NSString *)=^void *(NSString *text){
        void *ex=NULL,*args[]={string_new(text.UTF8String)};
        if(!args[0])return NULL;
        args[0]=runtime_invoke(decode,NULL,args,&ex);
        if(ex||!args[0])return NULL;
        void *data=object_new(ba);
        if(!data)return NULL;
        runtime_invoke(ctor,data,args,&ex);
        if(ex)return NULL;
        args[0]=data;
        void *out=runtime_invoke(binary,NULL,args,&ex);
        return (!ex && out && object_get_class(out)==sfs)?out:NULL;
    };
    void *args[]={unpack(wire)};
    if(!args[0]){note(@"Profile payload unreadable");return NO;}
    runtime_invoke(parse,NULL,args,&err);
    if(!err && !reload)return YES;
    if(!err){
        void *params[]={sceneName,&mode};
        void *operation=runtime_invoke(async?:load,NULL,params,&err);
        if(!err && (!async||operation))return YES;
    }
    if(previousWire.length){
        err=NULL;args[0]=unpack(previousWire);
        if(args[0])runtime_invoke(parse,NULL,args,&err);
    }
    note(@"Unity rejected profile refresh");
    return NO;











}

// Safely invoke a static Unity Action / Action<int> / Action<long> delegate field on UserInfo
// to immediately refresh Home HUD counters without ever dropping the SFS2X TCP connection.
static void invokeStaticActionIfPresent(void *uiCls, const char *delegateFieldName, BOOL hasIntArg, int32_t intArg, BOOL hasLongArg, int64_t longArg,
    void *(*class_get_field_from_name)(void *, const char *),
    void (*field_static_get_value)(void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*method_get_param)(void *, uint32_t),
    int (*type_get_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **)) {
    if (!uiCls || !delegateFieldName) return;
    void *f = class_get_field_from_name(uiCls, delegateFieldName);
    if (!f) return;
    void *delObj = NULL;
    field_static_get_value(f, &delObj);
    if (!delObj) return;
    void *delCls = object_get_class(delObj);
    if (!delCls) return;
    void *m0 = class_get_method_from_name(delCls, "Invoke", 0);
    if (m0) {
        void *err = NULL;
        runtime_invoke(m0, delObj, NULL, &err);
        return;
    }
    void *m1 = class_get_method_from_name(delCls, "Invoke", 1);
    if (m1 && method_get_param && type_get_type) {
        void *p0 = method_get_param(m1, 0);
        int pt = p0 ? type_get_type(p0) : 0;
        void *err = NULL;
        if (pt == 0x08 && hasIntArg) {
            int32_t v = intArg;
            void *args[] = { &v };
            runtime_invoke(m1, delObj, args, &err);
        } else if (pt == 0x0a && hasLongArg) {
            int64_t v = longArg;
            void *args[] = { &v };
            runtime_invoke(m1, delObj, args, &err);
        }
    }
}

// Live-sync Admin Panel edits (top-up, gold, gold_star, energy, exp, stones, node) into Unity's
// UserInfo on the main thread WITHOUT disconnecting TCP or triggering "Mất kết nối"!
static void applyLiveSyncToUnity(NSBundle *framework, NSDictionary *sync) {
    if (!framework || ![sync isKindOfClass:NSDictionary.class] || !sync.count) return;
    CFBundleRef lib = CFBundleGetBundleWithIdentifier((__bridge CFStringRef)framework.bundleIdentifier);
    if (!lib) return;
#define API(ret,fn,signature) ret (*fn)signature = (ret (*)signature)CFBundleGetFunctionPointerForName(lib,CFSTR("il2cpp_" #fn)); if (!fn) return;
    API(void *,thread_current,(void))
    API(void *,domain_get,(void))
    API(void **,domain_get_assemblies,(void *,size_t *))
    API(void *,assembly_get_image,(void *))
    API(void *,class_from_name,(void *,const char *,const char *))
    API(void *,class_get_field_from_name,(void *,const char *))
    API(void *,field_get_type,(void *))
    API(int,type_get_type,(void *))
    API(void,field_static_get_value,(void *,void *))
    API(void,field_static_set_value,(void *,void *))
    API(void *,object_get_class,(void *))
    API(void *,class_get_method_from_name,(void *,const char *,int))
    API(void *,method_get_param,(void *,uint32_t))
    API(void *,runtime_invoke,(void *,void *,void **,void **))
#undef API
    if (!thread_current()) return;
    void *domain = domain_get();
    if (!domain) return;
    size_t n = 0;
    void **asms = domain_get_assemblies(domain, &n);
    if (!asms || !n || n > 4096) return;
    void *uiCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "", "UserInfo");
    if (!uiCls) return;

    NSDictionary *intFields = @{
        @"gold": @"<Gold>k__BackingField",
        @"gold_star": @"<GoldStar>k__BackingField",
        @"eng": @"<Energy>k__BackingField",
        @"ava_stone": @"<AvatarStone>k__BackingField",
        @"ava_stone_gift": @"<AvatarStoneGift>k__BackingField",
        @"arena_coin": @"<ArenaCoin>k__BackingField",
        @"total_topup": @"TotalTopup",
        @"node": @"CurrentNodePassed",
    };
    for (NSString *k in intFields) {
        NSNumber *num = sync[k];
        if (![num isKindOfClass:NSNumber.class]) continue;
        void *f = class_get_field_from_name(uiCls, [intFields[k] UTF8String]);
        if (!f) continue;
        int ft = type_get_type(field_get_type(f));
        if (ft == 0x08) {
            int32_t v = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [num longLongValue]));
            field_static_set_value(f, &v);
        } else if (ft == 0x0a) {
            int64_t v = MAX(0LL, [num longLongValue]);
            field_static_set_value(f, &v);
        }
    }
    NSNumber *expNum = sync[@"exp"];
    if ([expNum isKindOfClass:NSNumber.class]) {
        void *ef = class_get_field_from_name(uiCls, "Exp");
        if (ef) {
            int ft = type_get_type(field_get_type(ef));
            if (ft == 0x0a) {
                int64_t ev = MAX(0LL, [expNum longLongValue]);
                field_static_set_value(ef, &ev);
            } else if (ft == 0x08) {
                int32_t ev = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [expNum longLongValue]));
                field_static_set_value(ef, &ev);
            }
        }
        void *checkLv = class_get_method_from_name(uiCls, "CheckLevel", 0);
        if (checkLv) {
            void *err = NULL;
            runtime_invoke(checkLv, NULL, NULL, &err);
        }
    }
    // Fire HUD update delegates so Gold / Sao Vàng / Energy / ArenaCoin / Exp update on-screen immediately!
    if ([sync[@"gold"] isKindOfClass:NSNumber.class]) {
        int32_t v = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [sync[@"gold"] longLongValue]));
        invokeStaticActionIfPresent(uiCls, "OnChangeGold", YES, v, NO, 0,
            class_get_field_from_name, field_static_get_value, object_get_class,
            class_get_method_from_name, method_get_param, type_get_type, runtime_invoke);
    }
    if ([sync[@"gold_star"] isKindOfClass:NSNumber.class]) {
        int32_t v = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [sync[@"gold_star"] longLongValue]));
        invokeStaticActionIfPresent(uiCls, "OnChangeGoldStar", YES, v, NO, 0,
            class_get_field_from_name, field_static_get_value, object_get_class,
            class_get_method_from_name, method_get_param, type_get_type, runtime_invoke);
    }
    if ([sync[@"eng"] isKindOfClass:NSNumber.class]) {
        int32_t v = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [sync[@"eng"] longLongValue]));
        invokeStaticActionIfPresent(uiCls, "OnChangeEnergy", YES, v, NO, 0,
            class_get_field_from_name, field_static_get_value, object_get_class,
            class_get_method_from_name, method_get_param, type_get_type, runtime_invoke);
    }
    if ([sync[@"arena_coin"] isKindOfClass:NSNumber.class]) {
        int32_t v = (int32_t)MIN((long long)INT32_MAX, MAX(0LL, [sync[@"arena_coin"] longLongValue]));
        invokeStaticActionIfPresent(uiCls, "OnChangeArenaCoin", YES, v, NO, 0,
            class_get_field_from_name, field_static_get_value, object_get_class,
            class_get_method_from_name, method_get_param, type_get_type, runtime_invoke);
    }
    if ([expNum isKindOfClass:NSNumber.class]) {
        int64_t ev = MAX(0LL, [expNum longLongValue]);
        invokeStaticActionIfPresent(uiCls, "OnChangeExp", YES, (int32_t)MIN((long long)INT32_MAX, ev), YES, ev,
            class_get_field_from_name, field_static_get_value, object_get_class,
            class_get_method_from_name, method_get_param, type_get_type, runtime_invoke);
    }
    @synchronized(saveURL) { gForceArenaUnlockCheck = YES; }
    note(@"Live synced Admin changes to Unity (zero disconnect)");
}

// HomeController.Start() (0x516740 +0x67c) sets buildingArena.SetActive(UserInfo.Level >= 40) only once
// when Home first loads. When the player levels up to 40+ during a session (via battle/gifts/Admin),
// re-activate buildingArena immediately without needing to restart the app (event-driven, zero polling!).
static BOOL unlockHomeArenaBuilding(void **asms, size_t n,
    void *(*assembly_get_image)(void *),
    void *(*class_from_name)(void *, const char *, const char *),
    const char *(*class_get_name)(void *),
    void *(*class_get_type)(void *),
    void *(*type_get_object)(void *),
    void *(*class_get_field_from_name)(void *, const char *),
    int (*type_get_type)(void *),
    void (*field_get_value)(void *, void *, void *),
    void *(*object_get_class)(void *),
    void *(*class_get_method_from_name)(void *, const char *, int),
    void *(*class_get_methods)(void *, void **),
    const char *(*method_get_name)(void *),
    uint32_t (*method_get_param_count)(void *),
    void *(*method_get_param)(void *, uint32_t),
    void *(*method_get_return_type)(void *),
    void *(*runtime_invoke)(void *, void *, void **, void **),
    void *(*object_unbox)(void *)) {
    if (!class_get_type || !type_get_object || !field_get_value || !object_unbox) return NO;
    void *uObjCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Object");
    void *goCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "GameObject");
    void *compCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "UnityEngine", "Component");
    void *homeCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "", "HomeController");
    if (!uObjCls || !goCls || !homeCls) return NO;

    void *fArena = class_get_field_from_name(homeCls, "buildingArena");
    if (!fArena) return NO;
    void *findObjs = findSingleParamMethod(uObjCls, "FindObjectsOfType", 0x12, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type);
    if (!findObjs) return NO;
    void *homeTypeObj = type_get_object(class_get_type(homeCls));
    if (!homeTypeObj) return NO;
    void *fargs[] = { homeTypeObj }, *ferr = NULL;
    void *arr = runtime_invoke(findObjs, NULL, fargs, &ferr);
    if (ferr || !arr) return NO;

    void *sysArrCls = findManagedClass(asms, n, assembly_get_image, class_from_name, "System", "Array");
    void *arrCls = sysArrCls ? sysArrCls : object_get_class(arr);
    void *getLen = arrCls ? class_get_method_from_name(arrCls, "get_Length", 0) : NULL;
    void *getVal = arrCls ? findSingleParamMethod(arrCls, "GetValue", 0x08, -1,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type, type_get_type) : NULL;
    if (!getLen || !getVal) return NO;
    void *lerr = NULL;
    void *lenBox = runtime_invoke(getLen, arr, NULL, &lerr);
    if (lerr || !lenBox) return NO;
    int32_t count = *(int32_t *)object_unbox(lenBox);
    if (count <= 0 || count > 8) return NO;

    void *getGameObj = compCls ? class_get_method_from_name(compCls, "get_gameObject", 0) : NULL;
    void *getActiveSelf = class_get_method_from_name(goCls, "get_activeSelf", 0);
    void *setActive = class_get_method_from_name(goCls, "SetActive", 1);
    if (!getActiveSelf || !setActive) return NO;

    for (int32_t i = 0; i < count; i++) {
        void *gargs[] = { &i }, *gerr = NULL;
        void *hc = runtime_invoke(getVal, arr, gargs, &gerr);
        if (gerr || !hc) continue;
        void *arenaObj = NULL;
        field_get_value(hc, fArena, &arenaObj);
        if (!arenaObj) continue;
        void *go = NULL;
        void *acls = object_get_class(arenaObj);
        const char *aname = acls ? class_get_name(acls) : NULL;
        if (acls == goCls || (aname && strcmp(aname, "GameObject") == 0)) {
            go = arenaObj;
        } else if (getGameObj) {
            void *oerr = NULL;
            go = runtime_invoke(getGameObj, arenaObj, NULL, &oerr);
            if (oerr) go = NULL;
        }
        if (!go) continue;
        void *aerr = NULL;
        void *abox = runtime_invoke(getActiveSelf, go, NULL, &aerr);
        if (aerr || !abox) continue;
        if (!(*(uint8_t *)object_unbox(abox))) {
            uint8_t yes = 1;
            void *sargs[] = { &yes }, *serr = NULL;
            runtime_invoke(setActive, go, sargs, &serr);
            if (!serr) note(@"Home Arena building unlocked (Level >= 40)");
        }
        return YES;
    }
    return NO;
}

static BOOL localGameSettings(NSBundle *framework, NSDictionary *defaults) {
    static int tries, success;
    static BOOL apiResolved = NO;
    static void *(*thread_current)(void);
    static void *(*domain_get)(void);
    static void **(*domain_get_assemblies)(void *, size_t *);
    static void *(*assembly_get_image)(void *);
    static const char *(*image_get_name)(void *);
    static void *(*class_from_name)(void *, const char *, const char *);
    static void *(*class_from_type)(void *);
    static const char *(*class_get_name)(void *);
    static void *(*class_get_field_from_name)(void *, const char *);
    static unsigned (*field_get_flags)(void *);
    static void *(*field_get_type)(void *);
    static int (*type_get_type)(void *);
    static void (*field_static_get_value)(void *, void *);
    static void (*field_static_set_value)(void *, void *);
    static void *(*field_get_object)(void *, void *);
    static void *(*object_get_class)(void *);
    static void *(*class_get_method_from_name)(void *, const char *, int);
    static void *(*runtime_invoke)(void *, void *, void **, void **);
    static void *(*string_new)(const char *);
    static int32_t (*string_length)(void *);
    static const uint16_t *(*string_chars)(void *);
    static void (*runtime_class_init)(void *);
    static void *(*object_new)(void *);
    static void *(*class_get_type)(void *);
    static void *(*type_get_object)(void *);
    static void (*field_get_value)(void *, void *, void *);
    static void (*field_set_value)(void *, void *, void *);
    static void *(*class_get_methods)(void *, void **);
    static const char *(*method_get_name)(void *);
    static uint32_t (*method_get_param_count)(void *);
    static void *(*method_get_param)(void *, uint32_t);
    static void *(*method_get_return_type)(void *);
    static void *(*object_unbox)(void *);
    static void *(*class_get_parent)(void *);
    static void *cachedGameStaticCls = NULL;
    static void *cachedHostField = NULL;
    static void *cachedPortField = NULL;
    static void *cachedUserInfoGetPid = NULL;
    static void *cachedUserInfoLevelField = NULL;

    tries++;
    if (!apiResolved) {
        CFBundleRef lib = CFBundleGetBundleWithIdentifier((__bridge CFStringRef)framework.bundleIdentifier);
        if (!lib) { if(tries==3)note(@"Unity bundle not ready");return NO; }
#define LOAD_API(fn) fn = CFBundleGetFunctionPointerForName(lib,CFSTR("il2cpp_" #fn)); if (!fn) { if(tries==3)note(@"Unity API unavailable");return NO; }
#define LOAD_OPT(fn) fn = CFBundleGetFunctionPointerForName(lib,CFSTR("il2cpp_" #fn));
        LOAD_API(thread_current); LOAD_API(domain_get); LOAD_API(domain_get_assemblies);
        LOAD_API(assembly_get_image); LOAD_API(image_get_name); LOAD_API(class_from_name);
        LOAD_API(class_from_type); LOAD_API(class_get_name); LOAD_API(class_get_field_from_name);
        LOAD_API(field_get_flags); LOAD_API(field_get_type); LOAD_API(type_get_type);
        LOAD_API(field_static_get_value); LOAD_API(field_static_set_value); LOAD_API(field_get_object);
        LOAD_API(object_get_class); LOAD_API(class_get_method_from_name); LOAD_API(runtime_invoke);
        LOAD_API(string_new); LOAD_API(string_length); LOAD_API(string_chars);
        LOAD_OPT(runtime_class_init); LOAD_OPT(object_new); LOAD_OPT(class_get_type);
        LOAD_OPT(type_get_object); LOAD_OPT(field_get_value); LOAD_OPT(field_set_value);
        LOAD_OPT(class_get_methods); LOAD_OPT(method_get_name); LOAD_OPT(method_get_param_count);
        LOAD_OPT(method_get_param); LOAD_OPT(method_get_return_type); LOAD_OPT(object_unbox);
        LOAD_OPT(class_get_parent);
#undef LOAD_API
#undef LOAD_OPT
        apiResolved = YES;
    }
    if (!thread_current()) return NO;
    void *domain = domain_get();
    if (!domain) return NO;
    size_t n = 0;
    void **asms = domain_get_assemblies(domain, &n);
    if (!asms || !n || n > 4096) return NO;

    if (!cachedGameStaticCls) {
        for (size_t i = 0; i < n; i++) {
            void *image = assembly_get_image(asms[i]);
            if (!image) continue;
            const char *file = image_get_name(image);
            if (!file || strcmp(file, "Assembly-CSharp.dll")) continue;
            cachedGameStaticCls = class_from_name(image, "", "GameStatic");
            void *uiCls = class_from_name(image, "", "UserInfo");
            if (uiCls) {
                cachedUserInfoGetPid = class_get_method_from_name(uiCls, "get_CurrentPetId", 0);
                void *lf = class_get_field_from_name(uiCls, "Level");
                if (lf && type_get_type(field_get_type(lf)) == 0x08) cachedUserInfoLevelField = lf;
            }
            if (cachedGameStaticCls) break;
        }
    }
    void *cls = cachedGameStaticCls;
    if (!cls) { if(tries==3)note(@"Game config class unavailable"); return NO; }
    if (!cachedHostField || !cachedPortField) {
        cachedHostField = class_get_field_from_name(cls, "IP");
        cachedPortField = class_get_field_from_name(cls, "Port");
    }
    void *host = cachedHostField;
    void *port = cachedPortField;
    if (!host || !port || (field_get_flags(host)&0x70)!=0x10 || (field_get_flags(port)&0x70)!=0x10 ||
        type_get_type(field_get_type(host))!=0x0e || type_get_type(field_get_type(port))!=0x08) {
        if (tries==3) note(@"Game config schema mismatch");
        return NO;
    }
    static const uint16_t local[]={'1','2','7','.','0','.','0','.','1'};
    void *name = NULL; int32_t value = 0;
    field_static_get_value(host, &name);
    field_static_get_value(port, &value);
    if (!name || string_length(name)!=9 || memcmp(string_chars(name),local,sizeof(local)) || value!=19011) {
        if (!success && tries<=3) note(@"Selecting offline game endpoint");
        void *property = field_get_object(host, cls);
        void *setter = property ? class_get_method_from_name(object_get_class(property), "SetValue", 2) : NULL;
        if (!setter) { if(tries==3)note(@"Missing managed field setter"); return NO; }
        void *ip = string_new("127.0.0.1");
        if (!ip) return NO;
        int32_t p = 19011;
        void *args[] = { NULL, ip }, *error = NULL;
        runtime_invoke(setter, property, args, &error);
        if (error) { if(tries==3)note(@"Endpoint assignment rejected"); return NO; }
        field_static_set_value(port, &p);
        field_static_get_value(host, &name);
        field_static_get_value(port, &value);
    }

    applyStaticConfigFields(asms, n, cls, defaults,
        assembly_get_image, class_from_name, class_from_type, class_get_name,
        runtime_class_init, object_new, type_get_object,
        class_get_field_from_name, field_get_type, type_get_type,
        field_static_get_value, field_static_set_value,
        field_get_object, object_get_class, class_get_method_from_name,
        class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type,
        runtime_invoke, string_new);

    // Event-driven battle patching: ONLY runs when LocalEngine signals InitGameArenaPVP / StartGame / StartGameComplete!
    // Guarantees 100% reliable ButtonSur + 5000000 card unlock on EVERY Arena match, while doing
    // ZERO FindObjectsOfType / ZERO GameObject.Find calls during Lobby, Upgrade, Events, and mid-battle!
    static int32_t cleanCardTicks = 0;
    static BOOL surrenderDoneForBattle = NO;
    int32_t ticksLeft = 0;
    @synchronized(saveURL) {
        ticksLeft = gArenaPatchTicks;
        if (ticksLeft >= 16) {
            cleanCardTicks = 0;
            surrenderDoneForBattle = NO;
        }
        if (gArenaPatchTicks > 0) gArenaPatchTicks--;
    }
    if (ticksLeft > 0) {
        if (!surrenderDoneForBattle) {
            if (enableArenaSurrenderButton(asms, n, YES,
                assembly_get_image, class_from_name, class_get_name, class_get_parent, class_get_type, type_get_object,
                class_get_field_from_name, type_get_type, field_get_value,
                object_get_class, class_get_method_from_name,
                class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type,
                runtime_invoke, string_new, object_unbox)) {
                surrenderDoneForBattle = YES;
            }
        }
        int32_t cardRes = unlockArenaBuffCards(asms, n,
            assembly_get_image, class_from_name, class_get_type, type_get_object,
            class_get_field_from_name, field_get_type, type_get_type,
            field_get_value, field_set_value, object_get_class, class_get_method_from_name,
            class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type,
            runtime_invoke, string_length, object_unbox);
        if (cardRes == 0) {
            cleanCardTicks++;
        } else {
            cleanCardTicks = 0;
        }
        // Once ButtonSur is enabled AND all support cards have stayed >= 5000000 for 2 consecutive ticks,
        // stop all scanning for the entire rest of the battle!
        if (surrenderDoneForBattle && cleanCardTicks >= 2) {
            @synchronized(saveURL) {
                if (gArenaPatchTicks < 15) gArenaPatchTicks = 0;
            }
        }
    }

    // Ultra-lightweight O(1) static int read for UserInfo.CurrentPetId (no assembly scan)
    if (cachedUserInfoGetPid && object_unbox) {
        void *err = NULL;
        void *boxed = runtime_invoke(cachedUserInfoGetPid, NULL, NULL, &err);
        if (!err && boxed) {
            int32_t pid = *(int32_t *)object_unbox(boxed);
            if (pid > 0) syncClientPet(pid);
        }
    }

    // Ultra-lightweight O(1) static int read for UserInfo.Level -> immediately unlock Home buildingArena at Lv.40+
    static int32_t lastCheckedLevel = -1;
    if (cachedUserInfoLevelField) {
        int32_t curLv = 0;
        field_static_get_value(cachedUserInfoLevelField, &curLv);
        BOOL forceArena = NO;
        @synchronized(saveURL) { forceArena = gForceArenaUnlockCheck; }
        static unsigned misses=0;
        if (curLv >= 40 && (lastCheckedLevel < 40 || forceArena)) {
            if(misses>4 && (++misses%8)!=0)return success;
            misses++;
            if (unlockHomeArenaBuilding(asms, n,
                assembly_get_image, class_from_name, class_get_name, class_get_type, type_get_object,
                class_get_field_from_name, type_get_type, field_get_value,
                object_get_class, class_get_method_from_name,
                class_get_methods, method_get_name, method_get_param_count, method_get_param, method_get_return_type,
                runtime_invoke, object_unbox)) {
                misses=0;lastCheckedLevel=curLv;
                @synchronized(saveURL) { gForceArenaUnlockCheck = NO; }
            }
        } else if (curLv >= 0 && curLv < 40) {
            lastCheckedLevel = curLv;
            @synchronized(saveURL) { gForceArenaUnlockCheck = NO; }
        }
    }

    BOOL ok = name && string_length(name)==9 && !memcmp(string_chars(name),local,sizeof(local)) && value==19011;
    if (!success && ok) note(@"Unity endpoint verified 127.0.0.1 port 19011");
    success = ok;
    return ok;
}
