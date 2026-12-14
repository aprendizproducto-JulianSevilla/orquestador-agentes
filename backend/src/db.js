/**
 * Opens and closes the Mongoose connection used by the server and the tests.
 * @param {string} uri MongoDB connection string.
 * @returns {Promise<void>} Resolves when the connection is ready or closed.
 */
import mongoose from "mongoose";

export async function connectDb(uri) {
  mongoose.set("strictQuery", true);
  if (mongoose.connection.readyState === 1) {
    return;
  }
  await mongoose.connect(uri);
}

export async function disconnectDb() {
  if (mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.disconnect();
}
