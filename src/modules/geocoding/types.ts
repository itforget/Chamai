export type ReverseGeocodeResult = {
  formattedAddress: string;
  street: string;
  number: string;
  district: string;
  city: string;
  state: string;
  postalCode: string;
  regionCandidates: string[];
};
