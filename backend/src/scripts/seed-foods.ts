import { prisma } from '../db/prisma.js';

interface FoodSeed {
  name: string;
  brand?: string;
  servingSize: number;
  servingUnit: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  isIndianCuisine?: boolean;
}

const verifiedFoods: FoodSeed[] = [
  // ----------------------------------------------------
  // Whole Food Proteins (USDA & ICMR-NIN) - Zero Whey Protein
  // ----------------------------------------------------
  {
    name: 'Whole Large Egg (Boiled/Poached)',
    servingSize: 1,
    servingUnit: 'egg (50g)',
    calories: 72,
    protein: 6.3,
    carbs: 0.4,
    fat: 4.8,
  },
  {
    name: 'Egg White (Boiled)',
    servingSize: 1,
    servingUnit: 'egg white (33g)',
    calories: 17,
    protein: 3.6,
    carbs: 0.2,
    fat: 0.1,
  },
  {
    name: 'Chicken Breast (Boneless, Pan-Cooked / Boiled)',
    servingSize: 100,
    servingUnit: 'g cooked',
    calories: 165,
    protein: 31.0,
    carbs: 0.0,
    fat: 3.6,
  },
  {
    name: 'Chicken Thigh (Skinless, Boneless, Cooked)',
    servingSize: 100,
    servingUnit: 'g cooked',
    calories: 179,
    protein: 24.7,
    carbs: 0.0,
    fat: 8.2,
  },
  {
    name: 'Rohu Fish (Labeo rohita, Raw)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 97,
    protein: 16.6,
    carbs: 4.4,
    fat: 1.4,
    isIndianCuisine: true,
  },
  {
    name: 'Katla Fish (Gibelion catla, Raw)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 111,
    protein: 17.8,
    carbs: 3.4,
    fat: 2.2,
    isIndianCuisine: true,
  },
  {
    name: 'Tilapia Fillet (Pan-Cooked)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 128,
    protein: 26.2,
    carbs: 0.0,
    fat: 2.7,
  },
  {
    name: 'Pomfret Fish (Silver Pomfret, Raw)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 102,
    protein: 17.2,
    carbs: 0.0,
    fat: 3.2,
    isIndianCuisine: true,
  },
  {
    name: 'Fresh Whole Milk Paneer (Cottage Cheese)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 265,
    protein: 18.3,
    carbs: 2.1,
    fat: 20.8,
    isIndianCuisine: true,
  },
  {
    name: 'Hung Curd / Greek Style Dahi',
    servingSize: 100,
    servingUnit: 'g',
    calories: 97,
    protein: 10.0,
    carbs: 3.6,
    fat: 5.0,
    isIndianCuisine: true,
  },
  {
    name: 'Plain Curd / Dahi (Cow Milk)',
    servingSize: 100,
    servingUnit: 'g',
    calories: 61,
    protein: 3.5,
    carbs: 4.7,
    fat: 3.3,
    isIndianCuisine: true,
  },
  {
    name: 'Soya Chunks (Defatted, Dry)',
    servingSize: 100,
    servingUnit: 'g dry',
    calories: 345,
    protein: 52.0,
    carbs: 33.0,
    fat: 0.5,
    fiber: 13.0,
    isIndianCuisine: true,
  },

  // ----------------------------------------------------
  // Grains, Rice & Breads (ICMR-NIN & USDA)
  // ----------------------------------------------------
  {
    name: 'Boiled White Rice (Basmati, Cooked)',
    servingSize: 100,
    servingUnit: 'g cooked',
    calories: 130,
    protein: 2.7,
    carbs: 28.2,
    fat: 0.3,
    fiber: 0.4,
    isIndianCuisine: true,
  },
  {
    name: 'Gobindobhog Rice (Cooked, Aromatic Short Grain)',
    servingSize: 100,
    servingUnit: 'g cooked',
    calories: 134,
    protein: 2.6,
    carbs: 29.5,
    fat: 0.4,
    isIndianCuisine: true,
  },
  {
    name: 'Brown Rice (Cooked)',
    servingSize: 100,
    servingUnit: 'g cooked',
    calories: 112,
    protein: 2.6,
    carbs: 23.5,
    fat: 0.9,
    fiber: 1.8,
    isIndianCuisine: true,
  },
  {
    name: 'Whole Wheat Roti / Chapati (Plain, Dry)',
    servingSize: 1,
    servingUnit: 'piece (~35g)',
    calories: 78,
    protein: 3.1,
    carbs: 15.5,
    fat: 0.4,
    fiber: 2.3,
    isIndianCuisine: true,
  },
  {
    name: 'Whole Wheat Roti with Ghee (1/2 tsp Ghee)',
    servingSize: 1,
    servingUnit: 'piece (~40g)',
    calories: 120,
    protein: 3.1,
    carbs: 15.5,
    fat: 5.1,
    fiber: 2.3,
    isIndianCuisine: true,
  },
  {
    name: 'Rolled Oats (Raw, Unsweetened)',
    servingSize: 40,
    servingUnit: 'g dry (1/2 cup)',
    calories: 154,
    protein: 5.3,
    carbs: 27.0,
    fat: 2.6,
    fiber: 4.0,
  },

  // ----------------------------------------------------
  // Dals & Legumes (Cooked Home-Style per 150g Katori)
  // ----------------------------------------------------
  {
    name: 'Yellow Moong Dal (Cooked with Tadka)',
    servingSize: 1,
    servingUnit: 'katori (150g)',
    calories: 145,
    protein: 7.2,
    carbs: 19.5,
    fat: 3.5,
    fiber: 3.8,
    isIndianCuisine: true,
  },
  {
    name: 'Masoor Dal / Red Lentil (Cooked with Jeera Tadka)',
    servingSize: 1,
    servingUnit: 'katori (150g)',
    calories: 148,
    protein: 8.4,
    carbs: 20.1,
    fat: 3.2,
    fiber: 4.1,
    isIndianCuisine: true,
  },
  {
    name: 'Chana Dal (Cooked with Spices)',
    servingSize: 1,
    servingUnit: 'katori (150g)',
    calories: 168,
    protein: 8.8,
    carbs: 23.4,
    fat: 3.8,
    fiber: 5.2,
    isIndianCuisine: true,
  },
  {
    name: 'Boiled Chickpeas / Kabuli Chana',
    servingSize: 100,
    servingUnit: 'g boiled',
    calories: 164,
    protein: 8.9,
    carbs: 27.4,
    fat: 2.6,
    fiber: 7.6,
    isIndianCuisine: true,
  },
  {
    name: 'Boiled Rajma / Red Kidney Beans',
    servingSize: 100,
    servingUnit: 'g boiled',
    calories: 127,
    protein: 8.7,
    carbs: 22.8,
    fat: 0.5,
    fiber: 6.4,
    isIndianCuisine: true,
  },

  // ----------------------------------------------------
  // Bengali Preparations with Oil Calibration
  // ----------------------------------------------------
  {
    name: 'Bengali Patla Machher Jhol (Rohu Fish Stew with Papaya & Potato)',
    servingSize: 1,
    servingUnit: 'bowl (1 pc fish + 150ml broth)',
    calories: 195,
    protein: 18.2,
    carbs: 9.5,
    fat: 8.4,
    isIndianCuisine: true,
  },
  {
    name: 'Bengali Home-Style Chicken Curry (Murgir Jhol with 1 pc Potato)',
    servingSize: 1,
    servingUnit: 'serving (150g chicken + gravy)',
    calories: 285,
    protein: 26.5,
    carbs: 8.2,
    fat: 14.5,
    isIndianCuisine: true,
  },
  {
    name: 'Paneer Bhurji (Home-Style with Onion, Tomato, Jeera)',
    servingSize: 150,
    servingUnit: 'g (1 cup)',
    calories: 270,
    protein: 16.5,
    carbs: 7.0,
    fat: 19.5,
    isIndianCuisine: true,
  },

  // ----------------------------------------------------
  // Nuts, Seeds & Healthy Fats
  // ----------------------------------------------------
  {
    name: 'Raw Almonds (Badam)',
    servingSize: 28,
    servingUnit: 'g (~23 kernels)',
    calories: 164,
    protein: 6.0,
    carbs: 6.1,
    fat: 14.2,
    fiber: 3.5,
  },
  {
    name: 'Raw Walnuts (Akhrot)',
    servingSize: 28,
    servingUnit: 'g (~14 halves)',
    calories: 185,
    protein: 4.3,
    carbs: 3.9,
    fat: 18.5,
    fiber: 1.9,
  },
  {
    name: 'Chia Seeds',
    servingSize: 15,
    servingUnit: 'g (1 tbsp)',
    calories: 73,
    protein: 2.5,
    carbs: 6.3,
    fat: 4.6,
    fiber: 5.1,
  },
  {
    name: 'Pure Mustard Oil (Sarson ka Tel)',
    servingSize: 5,
    servingUnit: 'g (1 tsp)',
    calories: 44,
    protein: 0.0,
    carbs: 0.0,
    fat: 5.0,
    isIndianCuisine: true,
  },
  {
    name: 'Pure Desi Ghee',
    servingSize: 5,
    servingUnit: 'g (1 tsp)',
    calories: 45,
    protein: 0.0,
    carbs: 0.0,
    fat: 5.0,
    isIndianCuisine: true,
  },
];

async function seedFoods() {
  console.log(`\n🌱 [Kinetix Seeder] Seeding ${verifiedFoods.length} authentic whole-food items...`);

  let created = 0;
  let updated = 0;
  for (const item of verifiedFoods) {
    const existing = await prisma.food.findFirst({
      where: { name: item.name },
    });

    const data = {
      name: item.name,
      brand: item.brand,
      servingSize: item.servingSize,
      servingUnit: item.servingUnit,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      fiber: item.fiber,
      isIndianCuisine: item.isIndianCuisine || false,
      verified: true,
    };

    if (existing) {
      await prisma.food.update({ where: { id: existing.id }, data });
      updated++;
    } else {
      await prisma.food.create({ data });
      created++;
    }
  }

  console.log(`✅ Seeded ${created} new food items and updated ${updated} existing items.`);
  await prisma.$disconnect();
}

seedFoods().catch(async (e) => {
  console.error('❌ Failed to seed foods:', e);
  await prisma.$disconnect();
  process.exit(1);
});
