/**
 * Abre y cierra la conexión Mongoose usada por el servidor y las pruebas.
 * @param {string} uri Cadena de conexión a MongoDB.
 * @returns {Promise<void>} Se resuelve cuando la conexión está lista o cerrada.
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
