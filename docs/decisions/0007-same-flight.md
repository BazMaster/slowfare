# 7. What counts as the same flight

**Problem.** Several suppliers sell the same flight, each in its own format. Showing it twice is annoying. Joining two different flights is worse: the visitor would pay for the wrong one.

**Options**

1. Same airports and similar times. Joins different airlines and codeshares.
2. All segments exactly equal: airline and number, both airports, departure and arrival.
3. Option 2 without the arrival time, because suppliers may disagree on it.

**Choice.** Option 2, in `Itinerary::flightKey()`.

- Times are compared as moments in UTC: `08:00+00:00` equals `09:00+01:00`.
- `VL 204`, `VL0204` and `vl204` are one number. A number in an unknown form only loses its spaces: we do not guess.
- Any difference, even five minutes, means two cards. When in doubt, we show two.

Offers are never merged, only shown together. Price, age, price check and selection belong to one offer of one supplier. The suppliers send no cabin, baggage or fare rules, and the page says so next to the compared offers. When a supplier starts to send them, they belong into `Offer`, and must be shown with each offer.

The key is calculated when an offer is read, not saved. So the database did not change, and searches from older versions work too. The browser does the grouping, because it already has the whole snapshot.

A sold out offer is deleted, not marked. A supplier that sells it again later simply adds it again. A cached answer can still contain it for a short time, and the price check finds that out.

**Cost.** One flight under two numbers (a codeshare) stays two cards. So does a flight whose times one supplier has not updated yet.
