'use strict';
const VehicleFactory = require('../models/VehicleFactory');

// Builds the JSON that the browser sees for a vehicle row. Works through the Vehicle parent type.
// availability: for rentals, the public "booked days" summary (dates only).
// withFloor: only the owner may see the hidden lowest acceptable price (lowestPrice). Buyers never get it.
function vehicleView(row, { withFloor = false, availability } = {}) {
  const v = VehicleFactory.fromRow(row);
  return {
    id: v.id, title: v.title, brand: v.brand, model: v.model, year: v.year, price: v.price,
    listingType: v.listingType, rentPricePerDay: v.rentPricePerDay, rentMinDays: v.rentMinDays, rentMaxDays: v.rentMaxDays,
    fuelAverage: v.fuelAverage, kilometers: v.kilometers, fuelType: v.fuelType, description: v.description,
    photoUrl: v.photoUrl, category: row.category_name,
    bodyType: row.body_type, seats: row.seats, engineCC: row.engine_cc,
    city: row.city, locationId: row.location_id, latitude: row.latitude, longitude: row.longitude,
    status: row.listing_status, rejectionReason: row.rejection_reason,
    deactivatedBy: row.deactivated_by || null, reactivationNote: row.reactivation_note || null,
    postedAt: row.post_date,
    listingFee: v.calculateListingFee(),
    ...(withFloor ? { lowestPrice: v.lowestPrice } : {}),
    ...(availability ? { availability } : {}),
    seller: { id: row.owner_id, name: row.seller_name, verified: row.seller_status === 'VERIFIED' },
  };
}
module.exports = vehicleView;