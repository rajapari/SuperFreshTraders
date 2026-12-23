YOUR WEBSITE FILES

To see the website: double-click index.html. No installation is needed.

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
  owner/           For you only: product-details.xlsx (everything on your Flipkart
                   listings) and an analytics example with made-up figures.
                   Do not upload this folder:
                   it has no password.

Good to know
  Text in [square brackets] is a blank for you to fill in.
  The WhatsApp buttons work once the number is in config.js. They open a chat with
  the message already written; the customer still presses Send in WhatsApp.
  No analytics service is connected.

UPI payment
  It stays off until upiId and upiName are filled in assets/js/config.js.
  The customer scans a QR code with Google Pay, PhonePe, Paytm or any UPI app, and
  the money goes straight to that UPI ID.
  The website cannot see whether the money arrived. Always check the amount in your
  own UPI app before you send the goods.
