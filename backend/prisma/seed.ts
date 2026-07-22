import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  await prisma.plan.upsert({
    where: { name: 'free' },
    update: {},
    create: {
      name: 'free',
      priceMonthly: 0,
      priceYearly: 0,
      resumeLimit: 2,
      aiCredits: 5,
      storageBytes: BigInt(52_428_800), // 50MB
    },
  })

  await prisma.plan.upsert({
    where: { name: 'pro' },
    update: {},
    create: {
      name: 'pro',
      priceMonthly: 1200,
      priceYearly: 9600,
      resumeLimit: 20,
      aiCredits: 100,
      storageBytes: BigInt(524_288_000), // 500MB
    },
  })

  await prisma.plan.upsert({
    where: { name: 'enterprise' },
    update: {},
    create: {
      name: 'enterprise',
      priceMonthly: 4900,
      priceYearly: 39200,
      resumeLimit: -1,
      aiCredits: -1,
      storageBytes: BigInt(5_368_709_120), // 5GB
    },
  })

  console.log('✅ Plans seeded')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
