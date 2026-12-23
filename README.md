# Pirith Ceremony Fund - setup from an Android tablet (Chrome)

## 1. GitHub Pages
1. github.com > New repository (Public).
2. Add file > Upload files > select ALL these files (not the zip) > Commit.
3. Settings > Pages > Deploy from a branch > main, / (root) > Save.
4. Site: https://YOURNAME.github.io/REPO/

## 2. Firebase (console.firebase.google.com)
1. Build > Authentication > Sign-in method > enable Google.
2. Authentication > Settings > Authorized domains > add YOURNAME.github.io
3. Build > Firestore Database > Create database (production mode).
4. Firestore > Rules > paste firestore.rules, put your Gmail in admin(), Publish.
5. Project settings > Your apps > Web (</>) > copy the config.

## 3. Connect
On GitHub open config.js > pencil icon > paste the config and your Gmail > Commit.

## 4. Use
- Approve entries: add #admin to the site address and sign in with your Gmail.
- A wrongly claimed number: in Firestore delete regs/MED-181-36 and the matching students document.
- Test with a second Google account before sharing the link.
