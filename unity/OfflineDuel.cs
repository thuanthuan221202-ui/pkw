using System;
using System.Runtime.InteropServices;
using System.Text;

namespace PKW.Offline {
    [Serializable] public class Actor {
        public int id, hp, maxHp, mp, rage, armor, blood;
    }
    [Serializable] public class Board {
        public int[] tiles;
        public Actor player, boss;
    }
    [Serializable] public class Turn : Board {
        public string side;
        public int from, to, waves, sword, eye, heal;
        public int[] counts;
    }
    [Serializable] public class Reply {
        public bool ok;
        public string error, mode, result, checkpoint;
        public int round, wins, star;
        public Board board;
        public Turn[] events;
        public int[] hint;
    }

    // Construct, invoke and dispose on the Unity main thread.
    public sealed class OfflineDuel : IDisposable {
        #if PKW_BRIDGE_TEST
        const string Lib = "PKBridge";
        #else
        const string Lib = "__Internal";
        #endif
        [DllImport(Lib)] static extern IntPtr PKDuelCreate();
        [DllImport(Lib)] static extern void PKDuelClose(IntPtr ctx);
        [DllImport(Lib)] static extern void PKDuelFree(IntPtr text);
        [DllImport(Lib)] static extern IntPtr PKDuelCall(IntPtr ctx, string op, string save, int a, int b, int expected);
        private IntPtr ctx;
        public OfflineDuel() {
            #if (UNITY_IOS && !UNITY_EDITOR) || PKW_BRIDGE_TEST
            ctx = PKDuelCreate();
            if(ctx==IntPtr.Zero) throw new InvalidOperationException("PKCore failed to start");
            #else
            throw new PlatformNotSupportedException("Build this plug-in for an iOS player");
            #endif
        }
        public void Dispose() {
            if(ctx!=IntPtr.Zero){PKDuelClose(ctx);ctx=IntPtr.Zero;}
        }
        public Reply Start(int mode, string previous = "") { return Call("start",previous,mode,0,0); }
        public Reply Resume(string save) { return Call("resume",save,0,0,0); }
        public Reply Hint(string save, int round) { return Call("hint",save,0,0,round); }
        public Reply Swap(string save,int round,int from,int to) { return Call("swap",save,from,to,round); }
        private Reply Call(string op,string save,int a,int b,int round) {
            if(ctx==IntPtr.Zero) throw new ObjectDisposedException("OfflineDuel");
            if(save==null || save.IndexOf('\0')>=0 || Encoding.UTF8.GetByteCount(save)>32768)
                throw new ArgumentException("Invalid checkpoint");
            IntPtr ptr=PKDuelCall(ctx,op,save,a,b,round);
            if(ptr==IntPtr.Zero) throw new InvalidOperationException("PKDuelCall failed");
            try {
                string json=Marshal.PtrToStringAnsi(ptr);
                #if PKW_BRIDGE_TEST
                return System.Text.Json.JsonSerializer.Deserialize<Reply>(json,
                    new System.Text.Json.JsonSerializerOptions {IncludeFields=true});
                #else
                return UnityEngine.JsonUtility.FromJson<Reply>(json);
                #endif
            } finally {PKDuelFree(ptr);}
        }
    }
}
