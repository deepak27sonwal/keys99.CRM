-- Booking details PDF: per-project note and numbered terms & conditions.
alter table public.projects
  add column if not exists booking_note text,
  add column if not exists booking_terms text;

-- Seed Mangalam Midas City from its sample booking form (only where still empty).
update public.projects set
  booking_note = coalesce(nullif(booking_note, ''), 'Stamp Duty, Registration, GST or any other tax applicable as per Government rules. Any changes in taxes For Central, State Government & Local Bodies will be applicable to Purchaser and Purchaser has to pay it time to time.'),
  booking_terms = coalesce(nullif(booking_terms, ''), E'Booking + GST Cheque should be in favour of "MANGALAM REALTY RERA DESIGNATED COLLECTION ACCOUNT MANGALAM MIDAS CITY".\nGovt taxes (Stamp Duty) to be paid in favor of "MANGALAM REALTY STAMP DUTY ACCOUNT" at the time of booking.\nBooking under this offer is not transferable & is valid for a limited period of time.\nCustomers should register the agreement within 21 days from the date of booking.\nThe above-mentioned taxes and duties are approximate and may change based on Govt policies.\nUnit cost above 50Lac would attract 1% TDS. Pay the TDS within 30 days from the date of agreement.\nSociety maintenance charges for up to 1 year of Rs.50,000/- for 2 BHK, Rs.60,000/- for 3 BHK Comfort & Rs.70,000/- for 3 BHK Grand plus GST to be paid at the time of possession.\nLegal fees Rs.15000/- to be paid before registration of Agreement.\nHome loan from the in-house banking team is mandatory. External bankers are not permitted. A charge of Rs. 25000/- will apply if an outside banker is engaged.\nCancellation charges applicable as per RERA norms.\nManagement reserves the right to refuse any booking without giving any reasons thereof.')
where lower(trim(name)) = 'mangalam midas city';
