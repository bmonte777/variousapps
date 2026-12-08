using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using Microsoft.Win32;

namespace Hush;

public partial class ImportWindow : Window
{
    private readonly Func<IEnumerable<(string Title, string Url, string Folder)>, int> _import;
    public int Imported { get; private set; }

    public ImportWindow(Func<IEnumerable<(string Title, string Url, string Folder)>, int> import)
    {
        _import = import;
        InitializeComponent();
        Loaded += async (_, _) =>
        {
            List<ImportSource> sources;
            try
            {
                sources = await Task.Run(BrowserImport.Find);
            }
            catch (Exception ex)
            {
                App.Log(ex);
                sources = new List<ImportSource>();
            }
            SourceList.Children.Clear();
            if (sources.Count == 0)
            {
                SourceList.Children.Add(new TextBlock
                {
                    Text = "No other browsers with bookmarks were found. Export a bookmarks file from your browser and use “From a bookmarks file…”.",
                    Style = (Style)FindResource("MutedText"),
                    TextWrapping = TextWrapping.Wrap,
                    Margin = new Thickness(12, 10, 12, 10)
                });
                return;
            }
            foreach (var s in sources) SourceList.Children.Add(Row(s));
        };
    }

    private Button Row(ImportSource s)
    {
        var name = new TextBlock { Text = s.Name, FontSize = 14 };
        var count = new TextBlock { Text = $"{s.Items.Count:N0} bookmarks", Style = (Style)FindResource("MutedText"), FontSize = 12 };
        var action = new TextBlock { Text = "Import", FontWeight = FontWeights.SemiBold, VerticalAlignment = VerticalAlignment.Center };
        action.SetResourceReference(TextBlock.ForegroundProperty, "AccentBrush");
        var left = new StackPanel();
        left.Children.Add(name);
        left.Children.Add(count);
        var grid = new Grid();
        grid.Children.Add(left);
        action.HorizontalAlignment = HorizontalAlignment.Right;
        grid.Children.Add(action);
        var b = new Button { Style = (Style)FindResource("MenuButton"), Content = grid };
        b.Click += (_, _) =>
        {
            int n = _import(s.Items);
            Imported += n;
            action.Text = n == 0 ? "Nothing new" : $"Added {n:N0} ✓";
            b.IsEnabled = n == 0;
            Status.Text = n == 0 ? $"You already have every bookmark from {s.Name}." : $"Added {n:N0} bookmarks from {s.Name}.";
        };
        return b;
    }

    private void File_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new OpenFileDialog
        {
            Filter = "Bookmarks (*.html;*.htm;*.json;Bookmarks)|*.html;*.htm;*.json;Bookmarks|All files|*.*",
            Title = "Choose a bookmarks file"
        };
        if (dlg.ShowDialog(this) != true) return;
        try
        {
            var items = BookmarkStore.ParseAny(File.ReadAllText(dlg.FileName));
            int n = _import(items);
            Imported += n;
            Status.Text = items.Count == 0 ? "That file has no bookmarks in it." : n == 0 ? "You already have every bookmark in that file." : $"Added {n:N0} bookmarks from {System.IO.Path.GetFileName(dlg.FileName)}.";
        }
        catch
        {
            Status.Text = "That file isn't a bookmarks file Hush can read.";
        }
    }

    private void Done_Click(object sender, RoutedEventArgs e) => Close();

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);

    private void Window_SourceInitialized(object? sender, EventArgs e)
    {
        try
        {
            var dark = Application.Current.Resources["BgBrush"] is System.Windows.Media.SolidColorBrush br && br.Color.R < 0x80 ? 1 : 0;
            DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 20, ref dark, 4);
        }
        catch
        {
        }
    }
}
