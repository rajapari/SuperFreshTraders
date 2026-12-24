YOUR WEBSITE FILES

To see the website: double-click index.html. No installation is needed.
The owner dashboard needs the server, so it works on your live website (see below).

What to change first
  assets/js/config.js     Company name, WhatsApp number, UPI ID, delivery charge,
                          Flipkart link, licence numbers
  assets/js/products.js   Your products, pack sizes and prices
  assets/img/             Put your product photos here, then name them in products.js
Open these with Notepad, edit the text between the quotes, save, and reload the page.

Pages
  index.html       Home
  products.html    Shop: all products
  order.html       Checkout: address, payment and order summary
  product.html     One product (opens from the products page)
  offers.html      Offers and promotions
  wholesale.html   Trade enquiries, about and contact
  delivery.html, returns.html, privacy.html
                   Your promises to customers. Change them if your rules change
  dashboard.html   Owner sign in and dashboard. Linked at the bottom of every page
  owner/           For you only: product-details.xlsx (everything on your Flipkart
                   listings) and an analytics example with made-up figures.
                   Do not upload this folder:
                   it has no password.

Good to know
  Text in [square brackets] is a blank for you to fill in.
  The WhatsApp buttons work once the number is in config.js. They open a chat with
  the message already written; the customer still presses Send in WhatsApp.
  Visits are counted on your dashboard without cookies or personal details. No outside
  analytics service is connected.

Owner dashboard (needs the website linked to GitHub in Netlify, not uploaded by hand)
  1. In Netlify open Project configuration, Environment variables, and add
     OWNER_PASSWORD with a password of 12 characters or more. Mark it as secret.
     Never write the password in these files.
  2. Deploy again, then open yourwebsite/dashboard.html and sign in.
  Changing OWNER_PASSWORD and deploying again signs out every device.
  Orders and customer details are kept in your Netlify account (Netlify Blobs). Use
  "Download a backup" on the Sales page every week.
  Orders from Flipkart are not collected automatically: add them with "Add order".

For a developer
  npm install, then: npm test      checks the server
                     npm run preview                  website and dashboard on this computer
                     npm run preview -- --sample      the same with made-up orders
  The build copies only the .html files and assets/ to dist/. Nothing else is published.

UPI payment
  It stays off until upiId and upiName are filled in assets/js/config.js.
  The customer scans a QR code with Google Pay, PhonePe, Paytm or any UPI app, and
  the money goes straight to that UPI ID.
  The website cannot see whether the money arrived. Always check the amount in your
  own UPI app before you send the goods.
