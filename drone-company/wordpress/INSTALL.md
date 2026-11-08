# Install guide

Everything below is point and click, in the normal WordPress admin screen. You need a WordPress site at your domain; most hosts install it for you from their control panel.

## 1. Install the theme

1. Log in to your site at yourdomain.com/wp-admin.
2. In the left menu, click **Appearance**, then **Themes**.
3. Click **Add New Theme** at the top, then **Upload Theme**.
4. Click **Choose File** and pick **vectrotor-theme.zip**.
5. Click **Install Now**, then **Activate**.

## 2. Import the demo content

1. In the left menu, click **Tools**, then **Import**.
2. Under **WordPress**, click **Install Now**, then **Run Importer**. The importer is free and made by WordPress.
3. Click **Choose File**, pick **vectrotor-demo-content.xml** and click **Upload file and import**.
4. Under **Assign Authors**, choose your own user from the drop-down.
5. Click **Submit**. Wait for "All done".

You now have 58 pages and 12 blog posts, in English and European Portuguese.

## 3. Apply the site settings

1. In the left menu, click **Appearance**, then **Vectrotor Setup**.
2. Click **Apply site settings**. This sets the Home page and clean web addresses.
3. Open your site. If a page says "Not Found", click **Settings**, **Permalinks**, then **Save Changes**.

## 4. Fill in your details

1. Click **Pages**, find **Contact**, and click **Edit**.
2. Find **[FILL: phone number]** and **[FILL: business address]** and replace them with your details.
3. Do the same on the Portuguese page **Fale connosco**.
4. Enquiries from the forms arrive at the email address in **Settings**, **General**, and are always stored under **Enquiries** in the left menu, even if email fails.
5. If email does not arrive, install the free **WP Mail SMTP** plugin from **Plugins**, **Add New** and follow its setup wizard.

## 5. Replace the placeholders with your photos

Every photo slot on the site is a labelled box saying what to shoot, the size, and the page.

1. Click **Media**, then **Add New**, and upload your photo.
2. Click the photo, then **Copy URL to clipboard**.
3. Go to **Pages**, find the page named on the box, and click **Edit**.
4. Click the **Custom HTML** block, and find the line beginning **[vt_ph**.
5. Delete from **[vt_ph** to its closing **]**, and paste this in its place, adding your link and a short description:

```
<img src="PASTE-THE-LINK-HERE" alt="Describe the photo" style="width:100%;border-radius:10px">
```

6. Click **Save**. Repeat for the Portuguese page.

## 6. Add client quotes and case studies

- **Testimonials:** on Home, replace **[vt_testimonial]** with **[vt_testimonial quote="Client words" name="Name, role, company"]**.
- **Case studies:** edit **Case Studies** and overwrite each slot with the real project details.

Only publish real client words and real results.

## 7. Change the name, colours or fonts

The name, colours and fonts are held in one file.

1. Click **Appearance**, then **Theme File Editor**. If your host hides it, use the file manager in your hosting control panel.
2. Open **assets/brand.json**.
3. Change the values, then click **Update File**.

Page colours are set near the top of **style.css**, in the lines starting **:root**.

## 8. Day/Night mode

The Day/Night button is on every page and remembers each visitor's choice. Nothing needs setting up.

## 9. Before going live

- Add your site to Google Search Console.
- Check every page in both languages using the PT/EN button at the top.
- Replace every placeholder you can. A placeholder left in a page is visible to visitors.
