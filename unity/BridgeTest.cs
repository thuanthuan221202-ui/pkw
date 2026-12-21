using System;
using PKW.Offline;
class BridgeTest {
    static void Check(bool ok,string name){if(!ok)throw new Exception(name);}
    static void Main(){
        string saved;
        int hp;
        using(var game=new OfflineDuel()){
            Check(game.Resume("broken").error=="BAD_SAVE","bad save");
            var before=game.Start(1);
            Check(before.ok && before.board.tiles.Length==64 && before.mode=="normal","initial");
            Check(game.Swap(before.checkpoint,0,0,63).error=="INVALID_MOVE","invalid");
            var pair=game.Hint(before.checkpoint,0).hint;
            var after=game.Swap(before.checkpoint,0,pair[0],pair[1]);
            Check(after.ok && after.round==1 && after.events.Length>=1,"turn");
            Check(after.events[0].side=="player" && after.events[0].eye>0 && after.events[0].tiles.Length==64,"eye");
            saved=after.checkpoint;hp=after.board.boss.hp;
        }
        using(var reopened=new OfflineDuel()){
            var after=reopened.Resume(saved);
            Check(after.ok && after.board.boss.hp==hp && after.board.player.blood>0,"restore");
            Check(reopened.Swap(saved,0,0,1).error=="STALE_ROUND","stale input");
            Check(reopened.Start(2,saved).mode=="hard","difficulty");
        }
        Console.WriteLine("::notice::C# to native JavaScriptCore bridge passed on macOS, including resume after context disposal.");
    }
}
