import { db } from '../../db';
import { paymentPackage, eventTemplate } from '../../db/schema';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';

async function seedDatabase() {
  try {
    logger.info('Starting database seeding...');

    // Seed payment packages
    const paymentPackages = [
      {
        id: uuidv4(),
        name: 'Starter',
        description: 'Perfect for small events with up to 50 guests',
        price: 99000,
        currency: 'IDR',
        maxEvents: 1,
        maxInvitationsPerEvent: 50,
        features: JSON.stringify([
          '1 Event',
          'Up to 50 Invitations',
          'Basic Templates',
          'Email Support',
          '1 Month Access'
        ]),
        isActive: true,
        sortOrder: 1,
      },
      {
        id: uuidv4(),
        name: 'Professional',
        description: 'Ideal for medium-sized events with up to 200 guests',
        price: 299000,
        currency: 'IDR',
        maxEvents: 3,
        maxInvitationsPerEvent: 200,
        features: JSON.stringify([
          '3 Events',
          'Up to 200 Invitations per Event',
          'Premium Templates',
          'Custom Domain',
          'Priority Support',
          '3 Month Access'
        ]),
        isActive: true,
        sortOrder: 2,
      },
      {
        id: uuidv4(),
        name: 'Enterprise',
        description: 'Best for large events and wedding planners',
        price: 899000,
        currency: 'IDR',
        maxEvents: 10,
        maxInvitationsPerEvent: 1000,
        features: JSON.stringify([
          '10 Events',
          'Up to 1000 Invitations per Event',
          'All Premium Templates',
          'Custom Domain',
          'White Label Option',
          'Dedicated Support',
          'Analytics Dashboard',
          '1 Year Access'
        ]),
        isActive: true,
        sortOrder: 3,
      },
    ];

    await db.insert(paymentPackage).values(paymentPackages).onConflictDoNothing();
    logger.info('Payment packages seeded successfully');

    // Seed event templates
    const eventTemplates = [
      {
        id: uuidv4(),
        name: 'Classic Wedding',
        description: 'Elegant and timeless wedding invitation template',
        eventType: 'wedding',
        thumbnailUrl: '/templates/classic-wedding-thumb.jpg',
        previewImageUrl: '/templates/classic-wedding-preview.jpg',
        category: 'wedding',
        isPremium: false,
        isActive: true,
        sortOrder: 1,
        metadata: JSON.stringify({
          theme: 'classic',
          colors: ['#ffffff', '#d4af37', '#333333'],
          fonts: ['Playfair Display', 'Montserrat'],
        }),
      },
      {
        id: uuidv4(),
        name: 'Modern Birthday',
        description: 'Fun and colorful birthday invitation template',
        eventType: 'birthday',
        thumbnailUrl: '/templates/modern-birthday-thumb.jpg',
        previewImageUrl: '/templates/modern-birthday-preview.jpg',
        category: 'birthday',
        isPremium: false,
        isActive: true,
        sortOrder: 1,
        metadata: JSON.stringify({
          theme: 'modern',
          colors: ['#ff6b6b', '#4ecdc4', '#45b7d1'],
          fonts: ['Poppins', 'Open Sans'],
        }),
      },
      {
        id: uuidv4(),
        name: 'Corporate Meeting',
        description: 'Professional business meeting invitation template',
        eventType: 'corporate',
        thumbnailUrl: '/templates/corporate-meeting-thumb.jpg',
        previewImageUrl: '/templates/corporate-meeting-preview.jpg',
        category: 'corporate',
        isPremium: false,
        isActive: true,
        sortOrder: 1,
        metadata: JSON.stringify({
          theme: 'corporate',
          colors: ['#2c3e50', '#34495e', '#ecf0f1'],
          fonts: ['Lato', 'Roboto'],
        }),
      },
      {
        id: uuidv4(),
        name: 'Garden Party',
        description: 'Romantic outdoor party invitation template',
        eventType: 'party',
        thumbnailUrl: '/templates/garden-party-thumb.jpg',
        previewImageUrl: '/templates/garden-party-preview.jpg',
        category: 'party',
        isPremium: true,
        isActive: true,
        sortOrder: 2,
        metadata: JSON.stringify({
          theme: 'garden',
          colors: ['#27ae60', '#f39c12', '#e8f5e8'],
          fonts: ['Dancing Script', 'Lato'],
        }),
      },
      {
        id: uuidv4(),
        name: 'Business Conference',
        description: 'Formal conference invitation template',
        eventType: 'corporate',
        thumbnailUrl: '/templates/business-conference-thumb.jpg',
        previewImageUrl: '/templates/business-conference-preview.jpg',
        category: 'corporate',
        isPremium: true,
        isActive: true,
        sortOrder: 3,
        metadata: JSON.stringify({
          theme: 'conference',
          colors: ['#1a1a1a', '#0066cc', '#f0f0f0'],
          fonts: ['Helvetica Neue', 'Arial'],
        }),
      },
    ];

    await db.insert(eventTemplate).values(eventTemplates).onConflictDoNothing();
    logger.info('Event templates seeded successfully');

    logger.info('Database seeding completed successfully');
  } catch (error) {
    logger.error('Database seeding failed:', error);
    process.exit(1);
  }
}

// Run the seed script
if (require.main === module) {
  seedDatabase()
    .then(() => {
      logger.info('Seeding completed. Exiting...');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Seeding failed:', error);
      process.exit(1);
    });
}

export { seedDatabase };