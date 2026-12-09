Endura - standalone app
=======================

Files (upload all of them to the top level of your GitHub repository, replacing older ones):
  index.html     page layout
  styles.css     all the looks: colours, fonts, dark and light themes, animations
  app.js         all the logic: plans, check-ins, rescheduling, charts, storage
  manifest.json  makes it installable as an app
  sw.js          offline support
  icon-192.png, icon-512.png, icon-maskable-512.png   app icons

Your training data never leaves your phone.

Updating later
- Upload the changed files over the old ones, then change VERSION in sw.js
  (e.g. endura-v2) so installed copies pick up the update. Your data is kept.

Changing the look
- Colours for both themes are at the top of styles.css (--red, --bg, --surf, ...).
