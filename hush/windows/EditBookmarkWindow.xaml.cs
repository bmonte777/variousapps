using System.Windows;

namespace Hush;

public partial class EditBookmarkWindow : Window
{
    public string TitleText => TitleBox.Text.Trim();
    public string UrlText => UrlBox.Text.Trim();
    public string FolderText => FolderBox.Text.Trim();

    public EditBookmarkWindow(string title, string url, string folder, IEnumerable<string>? folders = null)
    {
        InitializeComponent();
        FolderBox.ItemsSource = (folders ?? Enumerable.Empty<string>()).ToList();
        TitleBox.Text = title;
        UrlBox.Text = url;
        FolderBox.Text = folder;
        Loaded += (_, _) =>
        {
            TitleBox.Focus();
            TitleBox.SelectAll();
        };
    }

    private void Save_Click(object sender, RoutedEventArgs e)
    {
        if (UrlText.Length == 0) return;
        DialogResult = true;
    }
}
