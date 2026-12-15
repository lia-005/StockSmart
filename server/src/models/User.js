const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ROLES } = require('../utils/constants');

const SALT_ROUNDS = 10;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 100 },
    shopName: { type: String, required: [true, 'Shop name is required'], trim: true, maxlength: 100 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true, // creates a unique index: the database itself blocks duplicates
      lowercase: true, // normalisation: Rahul@X.com and rahul@x.com are the same person
      trim: true,
    },
    // select:false => queries do NOT return the hash unless we explicitly ask for it.
    password: { type: String, required: [true, 'Password is required'], select: false },
    role: { type: String, enum: ROLES, default: 'owner' },
  },
  { timestamps: true }
);

// Hash the password whenever it is set or changed. Plaintext is never saved.
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

userSchema.methods.comparePassword = function (plainPassword) {
  return bcrypt.compare(plainPassword, this.password);
};

// Safety net: even if a password hash is loaded, it is stripped from JSON output.
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
