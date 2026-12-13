'use strict';
const Car = require('./Car');
const Bike = require('./Bike');
const { ValidationError } = require('../errors');

// Builds the right subclass from a category name or a database row, so callers work with the parent type.
class VehicleFactory {
  static fromInput(categoryName, data) {
    if (categoryName === 'Car') return new Car(data);
    if (categoryName === 'Bike') return new Bike(data);
    throw new ValidationError('Category must be Car or Bike.', 'category');
  }
  static fromRow(row) {
    const data = {
      id: row.vehicle_id, ownerId: row.owner_id, categoryId: row.category_id, locationId: row.location_id,
      title: row.title, brand: row.brand, model: row.model_name, year: row.model_year, price: row.price, lowestPrice: row.lowest_price,
      listingType: row.listing_type || 'SALE', rentPricePerDay: row.rent_price_per_day, rentMinDays: row.rent_min_days, rentMaxDays: row.rent_max_days,
      fuelAverage: row.fuel_average, kilometers: row.kilometers, fuelType: row.fuel_type,
      description: row.description, photoUrl: row.photo_url,
      bodyType: row.body_type, seats: row.seats, engineCC: row.engine_cc,
    };
    return VehicleFactory.fromInput(row.category_name, data);
  }
}
module.exports = VehicleFactory;
