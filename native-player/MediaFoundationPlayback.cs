using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;

// Transitional explicit local MFPlay backend, not IMFMediaEngine and not a
// GPU certification. COM method slots follow the Windows SDK mfplay.h ABI.
public static class MediaFoundationPlayback
{
    private static readonly HashSet<string> Extensions = new(StringComparer.OrdinalIgnoreCase)
        { ".mp4",".m4v",".mov",".wmv",".wav",".mp3",".m4a",".aac",".wma" };
    public static bool Supports(string file)=>Extensions.Contains(Path.GetExtension(file));

    [DllImport("mfplay.dll",ExactSpelling=true,CharSet=CharSet.Unicode)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int MFPCreateMediaPlayer(string url,int autoplay,uint options,IntPtr callback,IntPtr window,out IntPtr player);
    [DllImport("ole32.dll",ExactSpelling=true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int PropVariantClear(ref Variant value);
    [StructLayout(LayoutKind.Explicit,Size=24)]
    private struct Variant
    {
        [FieldOffset(0)]public ushort Type;
        [FieldOffset(8)]public long Ticks;
    }
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int Simple(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int GetInt(IntPtr self,out int value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int PutInt(IntPtr self,int value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int GetFloat(IntPtr self,out float value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int PutFloat(IntPtr self,float value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int GetTime(IntPtr self,ref Guid type,out Variant value);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]private delegate int PutTime(IntPtr self,ref Guid type,ref Variant value);
    // The Windows SDK IMFPMediaPlayerCallback ABI is IUnknown + one void
    // method. Default MFPlay dispatch is on the creator's WinForms thread.
    [ComVisible(true),Guid("766C8FFB-5FDB-4FEA-A28D-B912996F51BD"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IPlayerCallback
    {
        [PreserveSig] void OnMediaPlayerEvent(IntPtr header);
    }
    [ComVisible(true),ClassInterface(ClassInterfaceType.None)]
    public sealed class PlayerCallback:IPlayerCallback
    {
        internal bool Ended,Failed,Closed;
        internal bool RewindPending,RewindReady;
        public void OnMediaPlayerEvent(IntPtr header)
        {
            if(Closed||header==IntPtr.Zero)return;
            // Only read the two fixed leading SDK fields; never retain the pointer.
            int kind=Marshal.ReadInt32(header),hr=Marshal.ReadInt32(header,4);
            if(hr<0||kind==10){Failed=true;return;}
            if(kind==11){Ended=true;return;} // MFP_EVENT_TYPE_PLAYBACK_ENDED
            if(kind==0||kind==2)Ended=false; // PLAY / STOP
            if(kind==3){Ended=false;if(RewindPending)RewindReady=true;} // POSITION_SET
        }
    }
    private sealed class Player:IDisposable
    {
        private IntPtr player;
        private readonly PlayerCallback callback=new();
        private long rewindDeadline;
        public Player(string file,IntPtr window)
        {
            IntPtr ptr=Marshal.GetComInterfaceForObject(callback,typeof(IPlayerCallback));
            try{
                int hr=MFPCreateMediaPlayer(file,0,0,ptr,window,out player);
                if(hr<0){Dispose();Marshal.ThrowExceptionForHR(hr);}
                if(player==IntPtr.Zero)throw new InvalidOperationException("No MF player");
            }finally{Marshal.Release(ptr);}
        }
        public bool Ended=>callback.Ended;
        public bool Failed=>callback.Failed;
        private bool Start()
        {
            if(callback.RewindPending)return true;
            if(!Ended)return Method<Simple>(3)(player)>=0;
            // Wait for the real asynchronous seek completion before replay.
            callback.RewindPending=true;callback.RewindReady=false;
            rewindDeadline=Environment.TickCount64+4000;
            Guid type=Guid.Empty;var v=new Variant{Type=20,Ticks=0};
            if(Method<PutTime>(7)(player,ref type,ref v)>=0)return true;
            callback.RewindPending=false;return false;
        }
        public void Advance()
        {
            if(!callback.RewindPending)return;
            if(callback.RewindReady){
                callback.RewindPending=false;callback.RewindReady=false;
                if(Method<Simple>(3)(player)<0)callback.Failed=true;
            }else if(Environment.TickCount64>=rewindDeadline){callback.RewindPending=false;callback.Failed=true;}
        }
        private T Method<T>(int slot)where T:Delegate=>Marshal.GetDelegateForFunctionPointer<T>(Marshal.ReadIntPtr(Marshal.ReadIntPtr(player),slot*IntPtr.Size));
        public int State=>Method<GetInt>(13)(player,out int n)>=0?n:-1;
        public bool Playing=>!Ended&&State==2;
        private long Time(int slot)
        {
            Guid type=Guid.Empty;Variant v=default;
            try{
                if(Method<GetTime>(slot)(player,ref type,out v)<0)return -1;
                return (v.Type==20||v.Type==21)&&v.Ticks>=0?v.Ticks/10000:-1;
            }finally{PropVariantClear(ref v);}
        }
        public long Position=>Time(8);
        public long Duration=>Time(9);
        public int? Volume=>Method<GetFloat>(19)(player,out float v)>=0&&float.IsFinite(v)?(int)Math.Clamp(Math.Round(v*100),0,100):null;
        public bool? Muted=>Method<GetInt>(23)(player,out int v)>=0?v!=0:null;
        public bool SetInitialAudio(int volume,bool muted)
        {
            if(!NativeCommands.ValidAudio(volume,0))return false;
            // MFPlay is opened without autoplay; set both properties and
            // verify them before the first Play, not after audible startup.
            return Method<PutInt>(24)(player,muted?1:0)>=0
                &&Method<PutFloat>(20)(player,volume/100f)>=0
                &&Volume==volume&&Muted==muted;
        }
        public bool Control(string name,double value=0)
        {
            if(player==IntPtr.Zero||!double.IsFinite(value))return false;
            switch(name){
                case "toggle":return callback.RewindPending?false:Playing?Method<Simple>(4)(player)>=0:Start();
                case "play":return Start();
                case "pause":if(callback.RewindPending){callback.RewindPending=false;callback.RewindReady=false;return true;}return Ended||Method<Simple>(4)(player)>=0;
                case "seek":
                    long duration=Duration;
                    if(callback.RewindPending||value<0||value>360000000||duration<=0)return false;
                    Guid type=Guid.Empty;var v=new Variant{Type=20,Ticks=(long)Math.Min(value,duration)*10000};
                    return Method<PutTime>(7)(player,ref type,ref v)>=0;
                case "volume":return value>=0&&value<=100&&Method<PutFloat>(20)(player,(float)value/100)>=0;
                case "mute":var muted=Muted;return muted.HasValue&&Method<PutInt>(24)(player,muted.Value?0:1)>=0;
                case "audio-level":
                    if(!NativeCommands.ValidAudio(value,0))return false;
                    return Method<PutFloat>(20)(player,(float)value/100)>=0&&Method<PutInt>(24)(player,value==0?1:0)>=0;
                case "audio-toggle":
                    if(!NativeCommands.ValidAudio(value,1)||!Volume.HasValue||!Muted.HasValue)return false;
                    if(Volume.Value==0)return Method<PutFloat>(20)(player,(float)value/100)>=0&&Method<PutInt>(24)(player,0)>=0;
                    return Method<PutInt>(24)(player,Muted.Value?0:1)>=0;
                case "rate":return value>=.5&&value<=4&&Method<PutFloat>(10)(player,(float)value)>=0;
                default:return false;
            }
        }
        public void Update(){if(player!=IntPtr.Zero)Method<Simple>(32)(player);}
        public void Dispose()
        {
            callback.Closed=true;
            if(player==IntPtr.Zero)return;
            try{Method<Simple>(38)(player);}finally{Marshal.Release(player);player=IntPtr.Zero;GC.KeepAlive(callback);}
        }
    }

    public static int Run(string file,long resume=0,bool selftest=false,int initialVolume=75,bool initialMuted=false)
    {
        if(!Supports(file))return 2;
        using var form=new Form{Text="OPSIS — Media Foundation (experimental)",Width=900,Height=580,MinimumSize=new Size(500,350)};
        var panel=new Panel{Dock=DockStyle.Fill,BackColor=Color.Black};
        var bar=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=45};
        var status=new Label{AutoSize=true,Text="Opening local media…"};
        Player? player=null;bool closing=false,ready=false,resumeIssued=false,initialAudioVerified=false,startIssued=false;int result=1,stage=0;
        var clock=Stopwatch.StartNew();long lastReport=0;bool volumeVerified=false,muteVerified=false;
        using var timer=new System.Windows.Forms.Timer{Interval=100};
        void Button(string caption,string action){var b=new Button{Text=caption,AutoSize=true};b.Click+=(_,_)=>{if(ready)player?.Control(action);};bar.Controls.Add(b);}
        Button("Play / Pause","toggle");Button("Mute","mute");bar.Controls.Add(status);form.Controls.Add(panel);form.Controls.Add(bar);
        void Fail(){if(closing)return;Program.HostEvent("error",0,0);form.Close();}
        void Report(string kind){if(player!=null)Program.HostEvent(kind,player.Position,player.Duration,null,player.Playing,player.Muted,player.Volume,initialAudioState:initialAudioVerified?"verified":"pending",ended:player.Ended); }
        panel.Resize+=(_,_)=>player?.Update();panel.Paint+=(_,_)=>player?.Update();
        form.Shown+=(_,_)=>{
            try{player=new Player(file,panel.Handle);clock.Restart();timer.Start();}
            catch{Fail();}
        };
        timer.Tick+=(_,_)=>{
            if(player==null||closing)return;
            try{
                player.Advance();if(player.Failed){result=5;Fail();return;}
                var position=player.Position;var duration=player.Duration;
                if(!ready){
                    if(clock.ElapsedMilliseconds>18000){Fail();return;}
                    if(!startIssued){
                        if(duration<=0)return;
                        if(!player.SetInitialAudio(initialVolume,initialMuted||initialVolume==0))return;
                        initialAudioVerified=true;
                        if(!player.Control("play")){Fail();return;}
                        startIssued=true;return;
                    }
                    if(!player.Playing||position<=0||duration<=0)return;
                    if(!resumeIssued&&resume>0){resumeIssued=true;if(!player.Control("seek",Math.Min(resume,Math.Max(0,duration-500)))){Fail();return;}return;}
                    ready=true;result=0;Report("ready");lastReport=clock.ElapsedMilliseconds;
                    if(!selftest&&Console.IsInputRedirected)Task.Run(()=>{
                        try{while(true){
                            var cmd=NativeCommands.Read(Console.In);if(cmd==null||form.IsDisposed)return;
                            var done=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                            form.BeginInvoke(new Action(()=>{try{NativeCommands.Ack(cmd,!closing&&ready&&player.Control(cmd.Name,cmd.Value));}finally{done.TrySetResult(true);}}));
                            if(!done.Task.Wait(5000))return;
                        }}catch{}
                    });
                }
                status.Text=TimeSpan.FromMilliseconds(Math.Max(0,position)).ToString(@"mm\:ss")+" / "+TimeSpan.FromMilliseconds(Math.Max(0,duration)).ToString(@"mm\:ss");
                if(clock.ElapsedMilliseconds-lastReport>=500){Report("position");lastReport=clock.ElapsedMilliseconds;}
                if(!selftest)return;
                if(clock.ElapsedMilliseconds>23000){result=5;Fail();return;}
                switch(stage){
                    case 0:
                        if(position<250)return;
                        if(!player.Control("pause"))throw new InvalidOperationException("Pause");
                        stage=1;break;
                    case 1:
                        if(player.State!=3)return;
                        if(!player.Control("seek",1000))throw new InvalidOperationException("Seek");
                        stage=2;break;
                    case 2:
                        if(Math.Abs(position-1000)>350)return;
                        // Actual player-local volume/mute readback, not OS mixer changes.
                        volumeVerified=player.Control("volume",40)&&player.Volume==40;
                        bool? before=player.Muted;
                        muteVerified=before.HasValue&&player.Control("mute")&&player.Muted==!before.Value&&player.Control("mute")&&player.Muted==before;
                        if(!player.Control("play"))throw new InvalidOperationException("Resume");
                        stage=3;break;
                    case 3:
                        if(!player.Playing||position<1250)return;
                        stage=4;break;
                    case 4:
                        if(!player.Ended)return;
                        Report("position");
                        if(!player.Control("play"))throw new InvalidOperationException("Replay");
                        stage=5;break;
                    case 5:
                        if(player.Ended||!player.Playing||position<150||position>duration-100)return;
                        Console.WriteLine(JsonSerializer.Serialize(new{engine="media-foundation-mfplay",durationMs=duration,positionMs=position,paused=true,seekVerified=true,resumed=true,initialAudioVerified,initialVolume,initialMuted,volumeVerified,muteVerified,eofVerified=true,replayVerified=true}));
                        result=initialAudioVerified&&volumeVerified&&muteVerified?0:5;form.Close();break;
                }
            }catch{result=5;Fail();}
        };
        form.FormClosing+=(_,_)=>{closing=true;timer.Stop();if(ready)Report("closed");player?.Dispose();player=null;};
        try{Application.Run(form);return result;}
        finally{player?.Dispose();}
    }
}
