// Your product list. Prices are the Flipkart prices on 23 December 2026: update them here when they change.
// id       short unique name, no spaces
// price    a number for each currency you sell in; leave a currency out to show "[price]"
//          currencies: INR, AED, SAR, QAR, KWD, OMR, BHD   e.g. price: { INR: 100, AED: 5 }
// photo    file in assets/img/ (a plain white background looks best)
// tint     background colour behind the photo
// The other lines are the text on the product page. Leave one empty ('') to hide it.
const SHELVES = ['Jaggery', 'Rice fryums'];

const PRODUCTS = [
  {
    id: 'jaggery-block', name: 'Pure Jaggery Block', size: '500 g', shelf: 'Jaggery',
    price: { INR: 169 }, photo: 'jaggery-block.jpg', tint: '#F8DC9E',
    flipkart: 'https://www.flipkart.com/superfreshtraders-pure-jaggery-block/p/itm6f05a8055d1ec?pid=JGRHT8RAXMF355NZ',
    about: 'Sugarcane jaggery in block form, ready to eat or cook with.',
    ingredients: '100% sugarcane juice (concentrated)',
    use: 'Ready to consume',
    storage: 'Keep in a cool, dark and dry place. After opening, keep in a clean, moisture-proof, airtight container.',
    nutrition: 'Energy 383 kcal, protein 0.4 g, carbohydrate 97.0 g, fat 0.1 g, sodium 30 mg',
    bestBefore: '6 months from packing',
    origin: 'India',
    packer: 'Super Fresh Traders, New no. 34, Old no. 12, Shanthi Nagar Main Road, 2nd Street, Adambakkam, Chennai - 600088'
  },
  {
    id: 'jaggery-powder', name: 'Pure Sugarcane Jaggery Powder', size: '500 g', shelf: 'Jaggery',
    price: { INR: 145 }, photo: 'jaggery-powder.jpg', tint: '#F2C9B4',
    flipkart: 'https://www.flipkart.com/superfreshtraders-pure-sugarcane-jaggery-powder/p/itmb65f7a7c17c02?pid=JGRHTBZMB9EGFTBN',
    about: 'Unrefined sugarcane jaggery in powder form. Also known as country sugar.',
    ingredients: '100% unrefined sugarcane juice (crystallized)',
    use: '',
    storage: 'Keep in a cool, dry and hygienic place. Once opened, move to a clean, moisture-proof, airtight container.',
    nutrition: 'Energy 383 kcal, protein 0.4 g, carbohydrate 95.0 g, sugars 90.0 g, fat 0.1 g, sodium 30 mg',
    bestBefore: '6 months from packing',
    origin: 'India',
    packer: 'Super Fresh Traders, New no. 34, Old no. 12, Shanthi Nagar Main Road, 2nd Street, Adambakkam, Chennai - 600088'
  },
  {
    id: 'killu-vathal', name: 'Rice Fritters (Killu Vathal)', size: '250 g', shelf: 'Rice fryums',
    price: { INR: 237 }, photo: 'rice-fritters-killu-vathal.jpg', tint: '#D5E3C3',
    flipkart: 'https://www.flipkart.com/superfreshtraders-raw-sun-dried-rice-fritters-killu-vathal-fryums/p/itm7d141de11803b?pid=FRYHTCHYDUWMGXZV',
    about: 'Raw, sun-dried rice fritters to fry at home until puffed and crisp. Vegetarian.',
    ingredients: 'Rice flour (88%), salt, green chilli, cumin seeds, asafoetida',
    use: 'Deep fry in hot oil for 3 to 5 seconds until puffed and crisp, or microwave for 30 to 45 seconds.',
    storage: 'Keep in a cool, dry and hygienic place away from moisture. Once opened, move to a clean, airtight container.',
    nutrition: 'Energy 362 kcal, protein 7.4 g, carbohydrate 76.8 g, fat 0.6 g, sodium 110 mg',
    bestBefore: '12 months from packing',
    origin: 'India',
    packer: 'Super Fresh Traders, New no. 34, Old no. 12, Shanthi Nagar Main Road, 2nd Street, Adambakkam, Chennai - 600088'
  },
  {
    id: 'rice-fryums', name: 'Rice Fryums', size: '250 g', shelf: 'Rice fryums',
    price: { INR: 215 }, photo: 'rice-fryums.jpg', tint: '#C6DDEA',
    flipkart: 'https://www.flipkart.com/superfreshtraders-raw-sun-dried-rice-fryums-fritters/p/itm2f528946c5c3b?pid=FRYHTCKQ6VSJZPUG',
    about: 'Raw, sun-dried rice fryums to fry at home until puffed and crisp. Vegetarian.',
    ingredients: 'Rice flour (88%), salt, green chilli, cumin seeds, asafoetida',
    use: 'Deep fry in hot oil for 3 to 5 seconds until puffed and crisp, or microwave for 30 to 45 seconds.',
    storage: 'Keep in a cool, dry and hygienic place away from moisture. Once opened, move to a clean, airtight container.',
    nutrition: 'Energy 362 kcal, protein 7.4 g, carbohydrate 76.8 g, fat 0.6 g, sodium 110 mg',
    bestBefore: '12 months from packing',
    origin: 'India',
    packer: 'Super Fresh Traders, New no. 34, Old no. 12, Shanthi Nagar Main Road, 2nd Street, Adambakkam, Chennai - 600088'
  }
];
