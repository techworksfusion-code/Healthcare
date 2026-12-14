import doctorPortrait from "../../Gemini_Generated_Image_c69ut7c69ut7c69u.png";
import clinicLogo from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (1).png";
import serviceImage1 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (2).png";
import serviceImage2 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (3).png";
import serviceImage3 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (4).png";
import serviceImage4 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (5).png";
import serviceImage5 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (6).png";
import serviceImage6 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (7).png";
import serviceImage7 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (8).png";
import serviceImage8 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (9).png";
import serviceImage9 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (10).png";
import serviceImage10 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (11).png";
import serviceImage11 from "../../Gemini_Generated_Image_c69ut7c69ut7c69u (12).png";

export { clinicLogo, doctorPortrait };

export const serviceImages = [
  serviceImage1,
  serviceImage2,
  serviceImage3,
  serviceImage4,
  serviceImage5,
  serviceImage6,
  serviceImage7,
  serviceImage8,
  serviceImage9,
  serviceImage10,
  serviceImage11,
];

export function getServiceImage(serviceNumber) {
  const imageIndex = Number.parseInt(serviceNumber, 10) - 1;
  return serviceImages[imageIndex];
}
