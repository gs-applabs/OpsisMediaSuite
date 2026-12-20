using System.Text;
using System.Text.Json;
using System.Windows.Threading;
using Forms = System.Windows.Forms;

// The taskbar player. One small helper that only draws the widget inside the Windows taskbar and reports
// its buttons: no keyboard hook, no mixer, no other apps' media sessions. It ends when its input closes.
static class Program
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [STAThread]
    public static void Main(string[] args)
    {
        Console.InputEncoding = Encoding.UTF8;
        Console.OutputEncoding = new UTF8Encoding(false);
        Forms.Application.SetHighDpiMode(Forms.HighDpiMode.PerMonitorV2);
        Forms.Application.EnableVisualStyles();
        if (args is ["--test-taskbar-placement"])
        {
            TaskbarSpectrum.Verify();
            TaskbarWidget.VerifyPlacement();
            Console.WriteLine("Taskbar placement, Windows theme palettes and artwork styling verified");
            return;
        }
        if (args is ["--test-explorer-taskbar"])
        {
            Console.WriteLine(TaskbarWidget.VerifyExplorer());
            return;
        }
        var dispatcher = Dispatcher.CurrentDispatcher;
        dispatcher.InvokeAsync(async () =>
        {
            try { await Run(); }
            finally { dispatcher.BeginInvokeShutdown(DispatcherPriority.Normal); }
        });
        Dispatcher.Run();
    }

    private static void Send(object message) => Console.WriteLine(JsonSerializer.Serialize(message, JsonOptions));

    private static async Task Run()
    {
        using var widget = new TaskbarWidget(action => Send(new { type = "widget", action }),
            status => Send(new { type = "taskbar-status", status }),
            (anchor, position) => Send(new { type = "taskbar-position", anchor, position }));
        Send(new { type = "ready" });
        // Console.In uses a synchronized reader. Keep its potentially blocking read off the window message loop.
        while (await Task.Run(Console.ReadLine) is { } line)
        {
            if (line.Length > 16_384) continue;
            try
            {
                using var request = JsonDocument.Parse(line);
                var input = request.RootElement;
                switch (String(input, "type"))
                {
                    case "configure":
                        widget.Configure(Bool(input, "widget"), Bool(input, "light"),
                            String(input, "openLabel"), String(input, "prevLabel"), String(input, "playLabel"), String(input, "nextLabel"),
                            String(input, "widgetPosition"), false, false, String(input, "lang", 2),
                            Number(input, "widgetOffset"), String(input, "dragLabel"));
                        break;
                    case "widget":
                        widget.Update(String(input, "title"), String(input, "artist"), String(input, "artwork", 12000),
                            Bool(input, "playing"), Bool(input, "canPlay"), Bool(input, "canPrev"), Bool(input, "canNext"), []);
                        break;
                    case "stop":
                        return;
                }
            }
            catch (Exception)
            {
                Send(new { type = "error" });
            }
        }
    }

    private static string String(JsonElement input, string name, int limit = 300) =>
        input.TryGetProperty(name, out var item) && item.ValueKind == JsonValueKind.String && item.GetString() is { } s
            ? s[..Math.Min(limit, s.Length)] : "";

    private static bool Bool(JsonElement input, string name) =>
        input.TryGetProperty(name, out var item) && item.ValueKind == JsonValueKind.True;

    private static double Number(JsonElement input, string name) =>
        input.TryGetProperty(name, out var item) && item.ValueKind == JsonValueKind.Number && item.TryGetDouble(out var n) &&
        double.IsFinite(n) ? Math.Clamp(n, 0, 1) : 0;
}
