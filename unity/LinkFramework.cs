#if UNITY_EDITOR && UNITY_IOS
using UnityEditor;
using UnityEditor.Callbacks;
using UnityEditor.iOS.Xcode;
namespace PKW.Offline.Editor {
    public static class LinkFramework {
        [PostProcessBuild(400)]
        public static void Link(BuildTarget platform,string output) {
            if(platform!=BuildTarget.iOS)return;
            string path=PBXProject.GetPBXProjectPath(output);
            var project=new PBXProject();
            project.ReadFromFile(path);
            project.AddFrameworkToProject(project.GetUnityFrameworkTargetGuid(),"JavaScriptCore.framework",false);
            project.WriteToFile(path);
        }
    }
}
#endif
