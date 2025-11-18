function to24Hour(timeStr) {
  if (!timeStr) return timeStr;
  const match = timeStr.match(/^(\d{1,2}):(\d{2})\s?(AM|PM)?$/i);
  if (!match) return timeStr; // already 24-hour
  let [_, hour, minute, period] = match;
  hour = parseInt(hour, 10);
  if (period) {
    if (period.toUpperCase() === "PM" && hour < 12) hour += 12;
    if (period.toUpperCase() === "AM" && hour === 12) hour = 0;
  }
  return `${hour.toString().padStart(2, "0")}:${minute}`;
}

function generateSlotsFor7Days(openingTime, closingTime, slotDuration, chargingTypes = []) {
  const slots = [];
  const now = new Date();

  openingTime = to24Hour(openingTime);
  closingTime = to24Hour(closingTime);

  for (let d = 0; d < 7; d++) {
    const date = new Date(now);
    date.setDate(now.getDate() + d);

    const [openHour, openMin] = openingTime.split(":").map(Number);
    const [closeHour, closeMin] = closingTime.split(":").map(Number);

    let start = new Date(date);
    start.setHours(openHour, openMin, 0, 0);

    let end = new Date(date);
    end.setHours(closeHour, closeMin, 0, 0);

    while (start < end) {
      const slotStart = `${String(start.getHours()).padStart(2, "0")}:${String(start.getMinutes()).padStart(2, "0")}`;
      const slotEndDate = new Date(start.getTime() + slotDuration * 60000);
      if (slotEndDate > end) break;
      const slotEnd = `${String(slotEndDate.getHours()).padStart(2, "0")}:${String(slotEndDate.getMinutes()).padStart(2, "0")}`;

      // ✅ Always attach chargingType
      const safeTypes = chargingTypes.length ? chargingTypes : ["AC"];
      safeTypes.forEach((type) => {
        slots.push({
          date,
          startTime: slotStart,
          endTime: slotEnd,
          chargingType: type || "AC",
          status: "available",
        });
      });

      start = slotEndDate;
    }
  }

  return slots;
}

module.exports = { generateSlotsFor7Days };
