const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/connection');

const CooperativeRevenueEntry = sequelize.define('CooperativeRevenueEntry', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  tenant_id: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'default'
  },
  category: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      isIn: [['registration_fee', 'monthly_admin_fee', 'investment_profit', 'operational_profit', 'other_income']]
    }
  },
  amount: {
    type: DataTypes.DECIMAL(15, 2),
    allowNull: false
  },
  member_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  member_application_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  member_name: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  member_psn: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  reference: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  receipt_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  source_key: {
    type: DataTypes.STRING(150),
    allowNull: true,
    unique: true
  },
  source_type: {
    type: DataTypes.STRING(60),
    allowNull: true
  },
  source_id: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  approved_by: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  approved_by_name: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  entry_date: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  metadata: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'cooperative_revenue_entries',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  indexes: [
    { fields: ['tenant_id'] },
    { fields: ['tenant_id', 'category'] },
    { fields: ['entry_date'] },
    { unique: true, fields: ['source_key'] }
  ]
});

module.exports = CooperativeRevenueEntry;
