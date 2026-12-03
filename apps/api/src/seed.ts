import mongoose from 'mongoose';
import { config } from './config.js';
import { Customer, Order, User, Vehicle } from './models.js';
import { hashPassword } from './password.js';

const password = process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123!';
const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@chevymania.local';

async function run(): Promise<void> {
  await mongoose.connect(config.MONGODB_URI);
  const passwordHash = await hashPassword(password);

  const admin = await User.findOneAndUpdate(
    { email: adminEmail },
    {
      name: 'Propietario Chevymania',
      firstName: 'Propietario',
      lastName: 'Chevymania',
      email: adminEmail,
      passwordHash,
      role: 'OWNER',
      status: 'ACTIVE',
      statusCode: 1,
      active: true,
    },
    { upsert: true, new: true },
  );

  const clientUser = await User.findOneAndUpdate(
    { email: 'cliente@chevymania.local' },
    {
      name: 'Cliente Demo',
      firstName: 'Cliente',
      lastName: 'Demo',
      email: 'cliente@chevymania.local',
      passwordHash,
      role: 'CUSTOMER',
      status: 'ACTIVE',
      statusCode: 1,
      active: true,
    },
    { upsert: true, new: true },
  );

  const customer = await Customer.findOneAndUpdate(
    { userId: clientUser.id },
    {
      userId: clientUser.id,
      name: 'Cliente Demo',
      phone: '5555555555',
      email: clientUser.email,
      rfc: 'XAXX010101000',
    },
    { upsert: true, new: true },
  );

  const vehicle = await Vehicle.findOneAndUpdate(
    { plate: 'CHEVY01' },
    {
      customerId: customer.id,
      plate: 'CHEVY01',
      vin: '1G1JC5SH6C4100001',
      brand: 'Chevrolet',
      model: 'Aveo',
      year: 2022,
      color: 'Blanco',
    },
    { upsert: true, new: true },
  );

  await Order.findOneAndUpdate(
    { folio: 'CM-DEMO001' },
    {
      vehicleId: vehicle.id,
      customerId: customer.id,
      folio: 'CM-DEMO001',
      complaint: 'Revisión general y ruido al frenar',
      status: 'DIAGNOSIS',
      diagnosis: 'Pendiente de revisión completa.',
    },
    { upsert: true },
  );

  console.log(
    `Datos listos. OWNER: ${admin.email}; Cliente: ${clientUser.email}; contraseña: ${password}`,
  );
  await mongoose.disconnect();
}

run().catch(error => {
  console.error(error);
  process.exit(1);
});
