// Your business details. Change the text between the quotes, save, and reload the page.
// Leave a value empty ('') until you have it: the website then shows a marked blank.
const CONFIG = {
  company: 'Super Fresh Traders',
  whatsapp: '917550001940',           // digits only, with country code and no +, e.g. '91XXXXXXXXXX'
  // UPI payment. It stays switched off until upiId and upiName are both filled in.
  upiId: '',              // the UPI ID that receives the money, e.g. 'yourname@bank'
  upiName: '',            // the payee name exactly as your UPI app shows it
  upiBusiness: false,     // true only for a business (merchant) UPI ID: adds the "Open my UPI app" button on phones.
                          // Google Pay and PhonePe often refuse that button for personal UPI IDs.
  deliveryCharge: null,   // rupees added to every order in India, e.g. 60, or 0 for free. null = agreed on WhatsApp
  email: 'superfreshtraders@gmail.com',
  address: 'New no. 34, Old no. 12, Shanthi Nagar Main Road, 2nd Street, Adambakkam, Chennai - 600088',
  flipkart: 'https://www.flipkart.com/food-products/pr?sid=eat&q=SuperFreshTraders&otracker=categorytree', // a Flipkart search page; replace with your store link if you have one
  gccMarketplaceName: '', // only if you sell on a marketplace in the GCC
  gccMarketplace: '',     // full link, starting with https://
  gstin: '33AGKPP4226H1ZF',
  fssai: '22426551000216',
  gccLicence: ''
};
