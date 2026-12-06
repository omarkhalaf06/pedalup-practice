// حساب المسافة والانبعاثات والسعرات الحرارية
exports.calculateRideMetrics = (durationMinutes) => {
  // متوسط سرعة العجلة: 15 كم/ساعة = 0.25 كم/دقيقة
  const distanceKm = Number((durationMinutes * 0.25).toFixed(2));
  
  // توفير CO2: حوالي 0.21 كجم لكل كم مقارنة بالسيارة
  const co2SavedKg = Number((distanceKm * 0.21).toFixed(2));
  
  // السعرات المحروقة: حوالي 30 سعرة لكل دقيقة ركوب
  const caloriesBurned = Math.round(durationMinutes * 30);

  return {
    distanceKm,
    co2SavedKg,
    caloriesBurned
  };
};