const path = require('path');
const mongoose = require(path.resolve(__dirname, '../backend/node_modules/mongoose'));
mongoose.connect('mongodb://127.0.0.1:27017/jaldrishti').then(async () => {
  const r = await mongoose.connection.collection('alerts').updateMany(
    { severity: 'Critical' },
    { $set: { severity: 'High' } }
  );
  console.log('Fixed', r.modifiedCount, 'alerts with invalid severity');
  await mongoose.disconnect();
  process.exit(0);
}).catch(e => { console.error(e.message); process.exit(1); });
