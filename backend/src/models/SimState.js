const mongoose = require('mongoose');

const simStateSchema = new mongoose.Schema({
  nodeId: { type: String, required: true, unique: true },
  state: { type: mongoose.Schema.Types.Mixed, required: true },
  lastTick: { type: Date, required: true }
});

module.exports = mongoose.model('SimState', simStateSchema);
