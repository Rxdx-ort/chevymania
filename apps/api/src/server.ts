import mongoose from 'mongoose';
import { app } from './app.js';
import { config } from './config.js';
import { getMailMode } from './services/mailer.js';

mongoose
  .connect(config.MONGODB_URI)
  .then(() => {
    const mailMode = getMailMode();
    app.listen(config.PORT, () => {
      console.log(`API activa en puerto ${config.PORT} · Correo: ${mailMode}`);
      if (mailMode === 'SIMULATED') {
        console.warn(
          '[MAIL] Modo simulado activo: configura RESEND_API_KEY o SMTP_HOST/SMTP_USER/SMTP_PASS para enviar correos reales.',
        );
      }
    });
  })
  .catch(error => {
    console.error('No se pudo conectar a MongoDB', error);
    process.exit(1);
  });
