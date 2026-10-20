export type ProductCategory =
  | "potato"
  | "pointed-gourd"
  | "pumpkin"
  | "papaya"
  | "eggplant"
  | "tomato"
  | "cucumber"
  | "bottle-gourd"
  | "leafy-greens"
  | "other";

export type ProductSaleUnit = "kg" | "piece";

export type Product = {
  id: string;
  name: string;
  englishName: string;
  category: ProductCategory;
  price: number;
  unit: string;
  saleUnit: ProductSaleUnit;
  minimumQuantity: number;
  quantityStep: number;
  imageUrl: string;
  fallbackEmoji: string;
  description: string;
  available: boolean;
  popular?: boolean;
};

export const categories: {
  id: ProductCategory;
  name: string;
  englishName: string;
  emoji: string;
}[] = [
  { id: "potato", name: "আলু", englishName: "Potato", emoji: "🥔" },
  { id: "pointed-gourd", name: "পটোল", englishName: "Pointed gourd", emoji: "🥒" },
  { id: "pumpkin", name: "মিষ্টিকুমড়া", englishName: "Pumpkin", emoji: "🎃" },
  { id: "papaya", name: "পেঁপে", englishName: "Papaya", emoji: "🥭" },
  { id: "eggplant", name: "বেগুন", englishName: "Eggplant", emoji: "🍆" },
  { id: "tomato", name: "টমেটো", englishName: "Tomato", emoji: "🍅" },
  { id: "cucumber", name: "শসা", englishName: "Cucumber", emoji: "🥒" },
  { id: "bottle-gourd", name: "লাউ", englishName: "Bottle gourd", emoji: "🥬" },
  { id: "leafy-greens", name: "শাকসবজি", englishName: "Leafy greens", emoji: "🥬" },
  { id: "other", name: "অন্যান্য সবজি", englishName: "Other vegetables", emoji: "🥕" },
];

export const products: Product[] = [
  {
    id: "potato-deshi",
    name: "দেশি আলু",
    englishName: "Potato",
    category: "potato",
    price: 35,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥔",
    description: "প্রতিদিনের রান্নার জন্য বাছাই করা আলু।",
    available: true,
    popular: true,
  },
  {
    id: "potol-fresh",
    name: "তাজা পটোল",
    englishName: "Pointed gourd potol",
    category: "pointed-gourd",
    price: 55,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1597362925123-77861d3fbac7?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥒",
    description: "ভাজি আর তরকারিতে মানানসই মৌসুমি সবজি।",
    available: true,
    popular: true,
  },
  {
    id: "pumpkin-sweet",
    name: "মিষ্টি কুমড়া",
    englishName: "Sweet pumpkin",
    category: "pumpkin",
    price: 45,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1570586437263-ab629fccc818?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🎃",
    description: "নরম মিষ্টি স্বাদের কুমড়া, নানা রান্নায় ব্যবহার করুন।",
    available: true,
  },
  {
    id: "papaya-green",
    name: "কাঁচা পেঁপে",
    englishName: "Green papaya",
    category: "papaya",
    price: 40,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1517282009859-f000ec3b26fe?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥭",
    description: "ঝোল, ভাজি কিংবা ভর্তার জন্য কাঁচা পেঁপে।",
    available: true,
  },
  {
    id: "eggplant-purple",
    name: "বেগুন",
    englishName: "Eggplant aubergine",
    category: "eggplant",
    price: 50,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1654414066642-8ec42f64c679?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🍆",
    description: "ভর্তা, ভাজি আর দারুণ বেগুনি বানাতে পারেন।",
    available: true,
    popular: true,
  },
  {
    id: "tomato-local",
    name: "দেশি টমেটো",
    englishName: "Tomato",
    category: "tomato",
    price: 60,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🍅",
    description: "সালাদ, ভর্তা আর রান্নায় রঙ ও স্বাদের ছোঁয়া।",
    available: true,
    popular: true,
  },
  {
    id: "cucumber-fresh",
    name: "শসা",
    englishName: "Cucumber",
    category: "cucumber",
    price: 45,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1604977042946-1eecc30f269e?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥒",
    description: "সালাদে কিংবা হালকা নাশতায় সতেজ সংযোজন।",
    available: true,
  },
  {
    id: "bottle-gourd-local",
    name: "দেশি লাউ",
    englishName: "Bottle gourd",
    category: "bottle-gourd",
    price: 65,
    unit: "পিস",
    saleUnit: "piece",
    minimumQuantity: 1,
    quantityStep: 1,
    imageUrl: "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥬",
    description: "পরিবারের পছন্দের ঝোল বা ডালনায় ব্যবহার করুন।",
    available: true,
  },
  {
    id: "spinach-bundle",
    name: "পালং শাক",
    englishName: "Spinach leafy greens",
    category: "leafy-greens",
    price: 25,
    unit: "আঁটি",
    saleUnit: "piece",
    minimumQuantity: 1,
    quantityStep: 1,
    imageUrl: "https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥬",
    description: "হালকা ভাজি বা ডালে যোগ করার জন্য পালং শাক।",
    available: true,
  },
  {
    id: "carrot-local",
    name: "গাজর",
    englishName: "Carrot",
    category: "other",
    price: 70,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "https://images.unsplash.com/photo-1445282768818-728615cc910a?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥕",
    description: "সালাদ, সবজি আর ঘরোয়া রান্নার পরিচিত উপকরণ।",
    available: true,
  },
  {
    id: "cauliflower",
    name: "ফুলকপি",
    englishName: "Cauliflower",
    category: "other",
    price: 55,
    unit: "পিস",
    saleUnit: "piece",
    minimumQuantity: 1,
    quantityStep: 1,
    imageUrl: "https://images.unsplash.com/photo-1568584711075-3d021a7c3ca3?auto=format&fit=crop&w=700&q=80",
    fallbackEmoji: "🥦",
    description: "ঝোল, ভাজি কিংবা মিশ্র সবজিতে দারুণ লাগে।",
    available: true,
  },
  {
    id: "okra-seasonal",
    name: "ঢেঁড়স",
    englishName: "Okra lady finger",
    category: "other",
    price: 48,
    unit: "কেজি",
    saleUnit: "kg",
    minimumQuantity: 500,
    quantityStep: 500,
    imageUrl: "",
    fallbackEmoji: "🌿",
    description: "সহজ ঝোল বা মচমচে ভাজির জন্য মৌসুমি ঢেঁড়স।",
    available: false,
  },
];
