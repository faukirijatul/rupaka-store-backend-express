import mongoose from 'mongoose';

if (!process.env.DATABASE_URI) {
  throw new Error('DATABASE_URI environment variable is required');
}

export const connectDb = async (): Promise<void> => {
  try {
    await mongoose.connect(process.env.DATABASE_URI as string, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    console.log('Database connected successfully');
  } catch (error) {
    console.error('Database connection failed:', error);
    process.exit(1);
  }

  mongoose.connection.on('error', (err) => {
    console.error('Database connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('Database disconnected');
  });
};
