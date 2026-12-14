/**
 * Process entry. Boots the app with the loaded configuration and listens.
 * @returns {void} The process stays up while the server listens.
 */
import { boot } from "./app.js";
import { config } from "./config.js";

const settings = config();
const app = await boot({ config: settings });
app.listen(settings.port, () => {
  console.log(`Orquestador API listening on port ${settings.port}`);
});
