// ============================================================================
// Nigraan — Normalized Academic Topic Catalog (3NF Taxonomy)
// ============================================================================
const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  id:          { type: String, unique: true, index: true },
  course_code: { type: String, required: true, uppercase: true, trim: true, index: true },
  name:        { type: String, required: true, trim: true },
  slug:        { type: String, lowercase: true, trim: true, index: true },
  description: { type: String, default: '', trim: true },
  keywords:    [{ type: String, lowercase: true, trim: true }],
  order_index: { type: Number, default: 0 }
}, { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } });

// Compound indexes for scaling & high-performance lookups
topicSchema.index({ course_code: 1, name: 1 }, { unique: true });
topicSchema.index({ course_code: 1, slug: 1 });
topicSchema.index({ course_code: 1, order_index: 1 });

topicSchema.methods.toClient = function () {
  const obj = this.toObject();
  obj.id = obj.id || obj._id.toString();
  return obj;
};

module.exports = mongoose.model('Topic', topicSchema);

