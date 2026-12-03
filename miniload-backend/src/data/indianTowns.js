// Curated Pan-India Cities, Tier-2/Tier-3 Towns, District HQs & Logistics Hubs
// Used for instant zero-latency matching, offline resilience, and district-level
// coordinate anchoring when India Post returns small village/post-office records.

export const INDIAN_TOWNS = [
  // Delhi NCR
  { name: 'New Delhi', district: 'New Delhi', state: 'Delhi', pincode: '110001', latitude: 28.6139, longitude: 77.209 },
  { name: 'Connaught Place', district: 'Central Delhi', state: 'Delhi', pincode: '110001', latitude: 28.6315, longitude: 77.2167 },
  { name: 'Okhla Industrial Area', district: 'South East Delhi', state: 'Delhi', pincode: '110020', latitude: 28.5355, longitude: 77.2732 },
  { name: 'Rohini', district: 'North West Delhi', state: 'Delhi', pincode: '110085', latitude: 28.7495, longitude: 77.0565 },
  { name: 'Dwarka', district: 'South West Delhi', state: 'Delhi', pincode: '110075', latitude: 28.5921, longitude: 77.046 },
  { name: 'Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', pincode: '201301', latitude: 28.5355, longitude: 77.391 },
  { name: 'Greater Noida', district: 'Gautam Buddha Nagar', state: 'Uttar Pradesh', pincode: '201308', latitude: 28.4744, longitude: 77.504 },
  { name: 'Ghaziabad', district: 'Ghaziabad', state: 'Uttar Pradesh', pincode: '201001', latitude: 28.6692, longitude: 77.4538 },
  { name: 'Gurugram', district: 'Gurugram', state: 'Haryana', pincode: '122001', latitude: 28.4595, longitude: 77.0266 },
  { name: 'Faridabad', district: 'Faridabad', state: 'Haryana', pincode: '121001', latitude: 28.4089, longitude: 77.3178 },

  // Uttar Pradesh (comprehensive Tier-1, Tier-2 & Tier-3 towns)
  { name: 'Lucknow', district: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001', latitude: 26.8467, longitude: 80.9462 },
  { name: 'Kanpur', district: 'Kanpur Nagar', state: 'Uttar Pradesh', pincode: '208001', latitude: 26.4499, longitude: 80.3319 },
  { name: 'Varanasi', district: 'Varanasi', state: 'Uttar Pradesh', pincode: '221001', latitude: 25.3176, longitude: 82.9739 },
  { name: 'Prayagraj', district: 'Prayagraj', state: 'Uttar Pradesh', pincode: '211001', latitude: 25.4358, longitude: 81.8463 },
  { name: 'Allahabad', district: 'Prayagraj', state: 'Uttar Pradesh', pincode: '211001', latitude: 25.4358, longitude: 81.8463 },
  { name: 'Agra', district: 'Agra', state: 'Uttar Pradesh', pincode: '282001', latitude: 27.1767, longitude: 78.0081 },
  { name: 'Gorakhpur', district: 'Gorakhpur', state: 'Uttar Pradesh', pincode: '273001', latitude: 26.7606, longitude: 83.3732 },
  { name: 'Meerut', district: 'Meerut', state: 'Uttar Pradesh', pincode: '250001', latitude: 28.9845, longitude: 77.7064 },
  { name: 'Bareilly', district: 'Bareilly', state: 'Uttar Pradesh', pincode: '243001', latitude: 28.367, longitude: 79.4304 },
  { name: 'Aligarh', district: 'Aligarh', state: 'Uttar Pradesh', pincode: '202001', latitude: 27.8974, longitude: 78.088 },
  { name: 'Moradabad', district: 'Moradabad', state: 'Uttar Pradesh', pincode: '244001', latitude: 28.8386, longitude: 78.7733 },
  { name: 'Saharanpur', district: 'Saharanpur', state: 'Uttar Pradesh', pincode: '247001', latitude: 29.968, longitude: 77.5552 },
  { name: 'Jhansi', district: 'Jhansi', state: 'Uttar Pradesh', pincode: '284001', latitude: 25.4484, longitude: 78.5685 },
  { name: 'Mathura', district: 'Mathura', state: 'Uttar Pradesh', pincode: '281001', latitude: 27.4924, longitude: 77.6737 },
  { name: 'Ayodhya', district: 'Ayodhya', state: 'Uttar Pradesh', pincode: '224001', latitude: 26.7922, longitude: 82.1998 },
  { name: 'Faizabad', district: 'Ayodhya', state: 'Uttar Pradesh', pincode: '224001', latitude: 26.7732, longitude: 82.1442 },
  { name: 'Firozabad', district: 'Firozabad', state: 'Uttar Pradesh', pincode: '283203', latitude: 27.1591, longitude: 78.3957 },
  { name: 'Muzaffarnagar', district: 'Muzaffarnagar', state: 'Uttar Pradesh', pincode: '251001', latitude: 29.4727, longitude: 77.7085 },
  { name: 'Shahjahanpur', district: 'Shahjahanpur', state: 'Uttar Pradesh', pincode: '242001', latitude: 27.8815, longitude: 79.911 },
  { name: 'Rampur', district: 'Rampur', state: 'Uttar Pradesh', pincode: '244901', latitude: 28.7983, longitude: 79.022 },
  { name: 'Ballia', district: 'Ballia', state: 'Uttar Pradesh', pincode: '277001', latitude: 25.758, longitude: 84.1487 },
  { name: 'Deoria', district: 'Deoria', state: 'Uttar Pradesh', pincode: '274001', latitude: 26.5024, longitude: 83.7791 },
  { name: 'Azamgarh', district: 'Azamgarh', state: 'Uttar Pradesh', pincode: '276001', latitude: 26.0739, longitude: 83.1859 },
  { name: 'Mau', district: 'Mau', state: 'Uttar Pradesh', pincode: '275101', latitude: 25.9417, longitude: 83.5611 },
  { name: 'Ghazipur', district: 'Ghazipur', state: 'Uttar Pradesh', pincode: '233001', latitude: 25.5878, longitude: 83.5783 },
  { name: 'Jaunpur', district: 'Jaunpur', state: 'Uttar Pradesh', pincode: '222001', latitude: 25.7464, longitude: 82.6837 },
  { name: 'Mirzapur', district: 'Mirzapur', state: 'Uttar Pradesh', pincode: '231001', latitude: 25.1337, longitude: 82.5644 },
  { name: 'Bhadohi', district: 'Bhadohi', state: 'Uttar Pradesh', pincode: '221401', latitude: 25.3951, longitude: 82.5698 },
  { name: 'Chandauli', district: 'Chandauli', state: 'Uttar Pradesh', pincode: '232104', latitude: 25.2602, longitude: 83.2683 },
  { name: 'Mughalsarai', district: 'Chandauli', state: 'Uttar Pradesh', pincode: '232101', latitude: 25.2838, longitude: 83.1156 },
  { name: 'Sonbhadra', district: 'Sonbhadra', state: 'Uttar Pradesh', pincode: '231216', latitude: 24.6877, longitude: 83.0686 },
  { name: 'Robertsganj', district: 'Sonbhadra', state: 'Uttar Pradesh', pincode: '231216', latitude: 24.6877, longitude: 83.0686 },
  { name: 'Basti', district: 'Basti', state: 'Uttar Pradesh', pincode: '272001', latitude: 26.814, longitude: 82.763 },
  { name: 'Khalilabad', district: 'Sant Kabir Nagar', state: 'Uttar Pradesh', pincode: '272175', latitude: 26.7731, longitude: 83.07 },
  { name: 'Siddharthnagar', district: 'Siddharthnagar', state: 'Uttar Pradesh', pincode: '272207', latitude: 27.2747, longitude: 83.0954 },
  { name: 'Maharajganj', district: 'Maharajganj', state: 'Uttar Pradesh', pincode: '273303', latitude: 27.1449, longitude: 83.5621 },
  { name: 'Kushinagar', district: 'Kushinagar', state: 'Uttar Pradesh', pincode: '274403', latitude: 26.7399, longitude: 83.887 },
  { name: 'Padrauna', district: 'Kushinagar', state: 'Uttar Pradesh', pincode: '274304', latitude: 26.9024, longitude: 83.9808 },
  { name: 'Gonda', district: 'Gonda', state: 'Uttar Pradesh', pincode: '271001', latitude: 27.1339, longitude: 81.9619 },
  { name: 'Bahraich', district: 'Bahraich', state: 'Uttar Pradesh', pincode: '271801', latitude: 27.5706, longitude: 81.5977 },
  { name: 'Sultanpur', district: 'Sultanpur', state: 'Uttar Pradesh', pincode: '228001', latitude: 26.2648, longitude: 82.0727 },
  { name: 'Pratapgarh', district: 'Pratapgarh', state: 'Uttar Pradesh', pincode: '230001', latitude: 25.897, longitude: 81.9453 },
  { name: 'Raebareli', district: 'Raebareli', state: 'Uttar Pradesh', pincode: '229001', latitude: 26.2345, longitude: 81.2409 },
  { name: 'Amethi', district: 'Amethi', state: 'Uttar Pradesh', pincode: '227405', latitude: 26.1541, longitude: 81.8142 },
  { name: 'Barabanki', district: 'Barabanki', state: 'Uttar Pradesh', pincode: '225001', latitude: 26.924, longitude: 81.184 },
  { name: 'Sitapur', district: 'Sitapur', state: 'Uttar Pradesh', pincode: '261001', latitude: 27.568, longitude: 80.6789 },
  { name: 'Hardoi', district: 'Hardoi', state: 'Uttar Pradesh', pincode: '241001', latitude: 27.3943, longitude: 80.1311 },
  { name: 'Lakhimpur Kheri', district: 'Lakhimpur Kheri', state: 'Uttar Pradesh', pincode: '262701', latitude: 27.9462, longitude: 80.7787 },
  { name: 'Unnao', district: 'Unnao', state: 'Uttar Pradesh', pincode: '209801', latitude: 26.5393, longitude: 80.4878 },
  { name: 'Fatehpur', district: 'Fatehpur', state: 'Uttar Pradesh', pincode: '212601', latitude: 25.928, longitude: 80.813 },
  { name: 'Banda', district: 'Banda', state: 'Uttar Pradesh', pincode: '210001', latitude: 25.4776, longitude: 80.3395 },
  { name: 'Etawah', district: 'Etawah', state: 'Uttar Pradesh', pincode: '206001', latitude: 26.7856, longitude: 79.0158 },
  { name: 'Mainpuri', district: 'Mainpuri', state: 'Uttar Pradesh', pincode: '205001', latitude: 27.2352, longitude: 79.0258 },
  { name: 'Farrukhabad', district: 'Farrukhabad', state: 'Uttar Pradesh', pincode: '209625', latitude: 27.3906, longitude: 79.58 },
  { name: 'Kannauj', district: 'Kannauj', state: 'Uttar Pradesh', pincode: '209725', latitude: 27.0514, longitude: 79.9137 },
  { name: 'Bulandshahr', district: 'Bulandshahr', state: 'Uttar Pradesh', pincode: '203001', latitude: 28.4069, longitude: 77.8498 },
  { name: 'Hapur', district: 'Hapur', state: 'Uttar Pradesh', pincode: '245101', latitude: 28.7306, longitude: 77.7759 },
  { name: 'Bijnor', district: 'Bijnor', state: 'Uttar Pradesh', pincode: '246701', latitude: 29.3724, longitude: 78.1358 },
  { name: 'Amroha', district: 'Amroha', state: 'Uttar Pradesh', pincode: '244221', latitude: 28.9044, longitude: 78.4673 },
  { name: 'Sambhal', district: 'Sambhal', state: 'Uttar Pradesh', pincode: '244302', latitude: 28.5904, longitude: 78.5718 },
  { name: 'Pilibhit', district: 'Pilibhit', state: 'Uttar Pradesh', pincode: '262001', latitude: 28.6312, longitude: 79.8044 },
  { name: 'Budaun', district: 'Budaun', state: 'Uttar Pradesh', pincode: '243601', latitude: 28.0362, longitude: 79.1265 },
  { name: 'Hathras', district: 'Hathras', state: 'Uttar Pradesh', pincode: '204101', latitude: 27.5956, longitude: 78.0518 },
  { name: 'Etah', district: 'Etah', state: 'Uttar Pradesh', pincode: '207001', latitude: 27.5588, longitude: 78.6626 },
  { name: 'Orai', district: 'Jalaun', state: 'Uttar Pradesh', pincode: '285001', latitude: 25.9898, longitude: 79.45 },
  { name: 'Lalitpur', district: 'Lalitpur', state: 'Uttar Pradesh', pincode: '284403', latitude: 24.6912, longitude: 78.4138 },
  { name: 'Akbarpur', district: 'Ambedkar Nagar', state: 'Uttar Pradesh', pincode: '224122', latitude: 26.4337, longitude: 82.5364 },

  // Bihar & Jharkhand
  { name: 'Patna', district: 'Patna', state: 'Bihar', pincode: '800001', latitude: 25.5941, longitude: 85.1376 },
  { name: 'Gaya', district: 'Gaya', state: 'Bihar', pincode: '823001', latitude: 24.7914, longitude: 85.0002 },
  { name: 'Bhagalpur', district: 'Bhagalpur', state: 'Bihar', pincode: '812001', latitude: 25.2425, longitude: 86.9842 },
  { name: 'Muzaffarpur', district: 'Muzaffarpur', state: 'Bihar', pincode: '842001', latitude: 26.1209, longitude: 85.3647 },
  { name: 'Darbhanga', district: 'Darbhanga', state: 'Bihar', pincode: '846004', latitude: 26.1542, longitude: 85.8918 },
  { name: 'Purnia', district: 'Purnia', state: 'Bihar', pincode: '854301', latitude: 25.7771, longitude: 87.4753 },
  { name: 'Arrah', district: 'Bhojpur', state: 'Bihar', pincode: '802301', latitude: 25.5541, longitude: 84.666 },
  { name: 'Begusarai', district: 'Begusarai', state: 'Bihar', pincode: '851101', latitude: 25.4182, longitude: 86.1272 },
  { name: 'Katihar', district: 'Katihar', state: 'Bihar', pincode: '854105', latitude: 25.5425, longitude: 87.5719 },
  { name: 'Munger', district: 'Munger', state: 'Bihar', pincode: '811201', latitude: 25.3708, longitude: 86.4734 },
  { name: 'Chhapra', district: 'Saran', state: 'Bihar', pincode: '841301', latitude: 25.7811, longitude: 84.7499 },
  { name: 'Siwan', district: 'Siwan', state: 'Bihar', pincode: '841226', latitude: 26.2196, longitude: 84.3567 },
  { name: 'Gopalganj', district: 'Gopalganj', state: 'Bihar', pincode: '841428', latitude: 26.4682, longitude: 84.4437 },
  { name: 'Buxar', district: 'Buxar', state: 'Bihar', pincode: '802101', latitude: 25.5647, longitude: 83.9777 },
  { name: 'Sasaram', district: 'Rohtas', state: 'Bihar', pincode: '821115', latitude: 24.949, longitude: 84.0314 },
  { name: 'Hajipur', district: 'Vaishali', state: 'Bihar', pincode: '844101', latitude: 25.6892, longitude: 85.2089 },
  { name: 'Samastipur', district: 'Samastipur', state: 'Bihar', pincode: '848101', latitude: 25.8629, longitude: 85.781 },
  { name: 'Motihari', district: 'East Champaran', state: 'Bihar', pincode: '845401', latitude: 26.647, longitude: 84.9166 },
  { name: 'Bettiah', district: 'West Champaran', state: 'Bihar', pincode: '845438', latitude: 26.8029, longitude: 84.5159 },
  { name: 'Saharsa', district: 'Saharsa', state: 'Bihar', pincode: '852201', latitude: 25.8835, longitude: 86.6006 },
  { name: 'Bihar Sharif', district: 'Nalanda', state: 'Bihar', pincode: '803101', latitude: 25.2048, longitude: 85.5186 },
  { name: 'Sitamarhi', district: 'Sitamarhi', state: 'Bihar', pincode: '843302', latitude: 26.5937, longitude: 85.4906 },
  { name: 'Madhubani', district: 'Madhubani', state: 'Bihar', pincode: '847211', latitude: 26.3537, longitude: 86.0717 },
  { name: 'Ranchi', district: 'Ranchi', state: 'Jharkhand', pincode: '834001', latitude: 23.3441, longitude: 85.3096 },
  { name: 'Jamshedpur', district: 'East Singhbhum', state: 'Jharkhand', pincode: '831001', latitude: 22.8046, longitude: 86.2029 },
  { name: 'Dhanbad', district: 'Dhanbad', state: 'Jharkhand', pincode: '826001', latitude: 23.7957, longitude: 86.4304 },
  { name: 'Bokaro', district: 'Bokaro', state: 'Jharkhand', pincode: '827001', latitude: 23.6693, longitude: 86.1511 },
  { name: 'Hazaribagh', district: 'Hazaribagh', state: 'Jharkhand', pincode: '825301', latitude: 23.9925, longitude: 85.3637 },
  { name: 'Deoghar', district: 'Deoghar', state: 'Jharkhand', pincode: '814112', latitude: 24.4852, longitude: 86.6948 },
  { name: 'Giridih', district: 'Giridih', state: 'Jharkhand', pincode: '815301', latitude: 24.1913, longitude: 86.3005 },

  // Maharashtra & Goa
  { name: 'Mumbai', district: 'Mumbai', state: 'Maharashtra', pincode: '400001', latitude: 19.076, longitude: 72.8777 },
  { name: 'Navi Mumbai', district: 'Thane', state: 'Maharashtra', pincode: '400703', latitude: 19.033, longitude: 73.0297 },
  { name: 'Thane', district: 'Thane', state: 'Maharashtra', pincode: '400601', latitude: 19.2183, longitude: 72.9781 },
  { name: 'Bhiwandi', district: 'Thane', state: 'Maharashtra', pincode: '421302', latitude: 19.2813, longitude: 73.0483 },
  { name: 'Pune', district: 'Pune', state: 'Maharashtra', pincode: '411001', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Pimpri-Chinchwad', district: 'Pune', state: 'Maharashtra', pincode: '411018', latitude: 18.6298, longitude: 73.7997 },
  { name: 'Nagpur', district: 'Nagpur', state: 'Maharashtra', pincode: '440001', latitude: 21.1458, longitude: 79.0882 },
  { name: 'Nashik', district: 'Nashik', state: 'Maharashtra', pincode: '422001', latitude: 19.9975, longitude: 73.7898 },
  { name: 'Aurangabad', district: 'Chhatrapati Sambhajinagar', state: 'Maharashtra', pincode: '431001', latitude: 19.8762, longitude: 75.3433 },
  { name: 'Chhatrapati Sambhajinagar', district: 'Chhatrapati Sambhajinagar', state: 'Maharashtra', pincode: '431001', latitude: 19.8762, longitude: 75.3433 },
  { name: 'Solapur', district: 'Solapur', state: 'Maharashtra', pincode: '413001', latitude: 17.6599, longitude: 75.9064 },
  { name: 'Kolhapur', district: 'Kolhapur', state: 'Maharashtra', pincode: '416001', latitude: 16.705, longitude: 74.2433 },
  { name: 'Amravati', district: 'Amravati', state: 'Maharashtra', pincode: '444601', latitude: 20.9374, longitude: 77.7796 },
  { name: 'Sangli', district: 'Sangli', state: 'Maharashtra', pincode: '416416', latitude: 16.8524, longitude: 74.5815 },
  { name: 'Jalgaon', district: 'Jalgaon', state: 'Maharashtra', pincode: '425001', latitude: 21.0077, longitude: 75.5626 },
  { name: 'Akola', district: 'Akola', state: 'Maharashtra', pincode: '444001', latitude: 20.7002, longitude: 77.0082 },
  { name: 'Latur', district: 'Latur', state: 'Maharashtra', pincode: '413512', latitude: 18.4088, longitude: 76.5604 },
  { name: 'Nanded', district: 'Nanded', state: 'Maharashtra', pincode: '431601', latitude: 19.1383, longitude: 77.321 },
  { name: 'Dhule', district: 'Dhule', state: 'Maharashtra', pincode: '424001', latitude: 20.9042, longitude: 74.7749 },
  { name: 'Ahmednagar', district: 'Ahilyanagar', state: 'Maharashtra', pincode: '414001', latitude: 19.0948, longitude: 74.748 },
  { name: 'Satara', district: 'Satara', state: 'Maharashtra', pincode: '415001', latitude: 17.6805, longitude: 74.0183 },
  { name: 'Panaji', district: 'North Goa', state: 'Goa', pincode: '403001', latitude: 15.4909, longitude: 73.8278 },
  { name: 'Margao', district: 'South Goa', state: 'Goa', pincode: '403601', latitude: 15.2832, longitude: 73.9862 },

  // Gujarat
  { name: 'Ahmedabad', district: 'Ahmedabad', state: 'Gujarat', pincode: '380001', latitude: 23.0225, longitude: 72.5714 },
  { name: 'Surat', district: 'Surat', state: 'Gujarat', pincode: '395003', latitude: 21.1702, longitude: 72.8311 },
  { name: 'Vadodara', district: 'Vadodara', state: 'Gujarat', pincode: '390001', latitude: 22.3072, longitude: 73.1812 },
  { name: 'Rajkot', district: 'Rajkot', state: 'Gujarat', pincode: '360001', latitude: 22.3039, longitude: 70.8022 },
  { name: 'Bhavnagar', district: 'Bhavnagar', state: 'Gujarat', pincode: '364001', latitude: 21.7645, longitude: 72.1519 },
  { name: 'Jamnagar', district: 'Jamnagar', state: 'Gujarat', pincode: '361001', latitude: 22.4707, longitude: 70.0577 },
  { name: 'Gandhinagar', district: 'Gandhinagar', state: 'Gujarat', pincode: '382010', latitude: 23.2156, longitude: 72.6369 },
  { name: 'Junagadh', district: 'Junagadh', state: 'Gujarat', pincode: '362001', latitude: 21.5222, longitude: 70.4579 },
  { name: 'Anand', district: 'Anand', state: 'Gujarat', pincode: '388001', latitude: 22.5645, longitude: 72.9289 },
  { name: 'Vapi', district: 'Valsad', state: 'Gujarat', pincode: '396191', latitude: 20.3893, longitude: 72.9106 },
  { name: 'Bharuch', district: 'Bharuch', state: 'Gujarat', pincode: '392001', latitude: 21.7051, longitude: 72.9959 },
  { name: 'Morbi', district: 'Morbi', state: 'Gujarat', pincode: '363641', latitude: 22.812, longitude: 70.8236 },
  { name: 'Mehsana', district: 'Mehsana', state: 'Gujarat', pincode: '384001', latitude: 23.588, longitude: 72.3693 },
  { name: 'Bhuj', district: 'Kutch', state: 'Gujarat', pincode: '370001', latitude: 23.242, longitude: 69.6669 },
  { name: 'Gandhidham', district: 'Kutch', state: 'Gujarat', pincode: '370201', latitude: 23.0753, longitude: 70.1337 },

  // Rajasthan
  { name: 'Jaipur', district: 'Jaipur', state: 'Rajasthan', pincode: '302001', latitude: 26.9124, longitude: 75.7873 },
  { name: 'Jodhpur', district: 'Jodhpur', state: 'Rajasthan', pincode: '342001', latitude: 26.2389, longitude: 73.0243 },
  { name: 'Kota', district: 'Kota', state: 'Rajasthan', pincode: '324001', latitude: 25.2138, longitude: 75.8648 },
  { name: 'Udaipur', district: 'Udaipur', state: 'Rajasthan', pincode: '313001', latitude: 24.5854, longitude: 73.7125 },
  { name: 'Ajmer', district: 'Ajmer', state: 'Rajasthan', pincode: '305001', latitude: 26.4499, longitude: 74.6399 },
  { name: 'Bikaner', district: 'Bikaner', state: 'Rajasthan', pincode: '334001', latitude: 28.0229, longitude: 73.3119 },
  { name: 'Alwar', district: 'Alwar', state: 'Rajasthan', pincode: '301001', latitude: 27.553, longitude: 76.6346 },
  { name: 'Bhilwara', district: 'Bhilwara', state: 'Rajasthan', pincode: '311001', latitude: 25.3407, longitude: 74.6313 },
  { name: 'Sikar', district: 'Sikar', state: 'Rajasthan', pincode: '332001', latitude: 27.6094, longitude: 75.1399 },
  { name: 'Bharatpur', district: 'Bharatpur', state: 'Rajasthan', pincode: '321001', latitude: 27.2152, longitude: 77.503 },
  { name: 'Pali', district: 'Pali', state: 'Rajasthan', pincode: '306401', latitude: 25.7711, longitude: 73.3234 },
  { name: 'Sri Ganganagar', district: 'Sri Ganganagar', state: 'Rajasthan', pincode: '335001', latitude: 29.9038, longitude: 73.8772 },
  { name: 'Bhiwadi', district: 'Khairthal-Tijara', state: 'Rajasthan', pincode: '301019', latitude: 28.2097, longitude: 76.8606 },

  // Madhya Pradesh & Chhattisgarh
  { name: 'Indore', district: 'Indore', state: 'Madhya Pradesh', pincode: '452001', latitude: 22.7196, longitude: 75.8577 },
  { name: 'Bhopal', district: 'Bhopal', state: 'Madhya Pradesh', pincode: '462001', latitude: 23.2599, longitude: 77.4126 },
  { name: 'Jabalpur', district: 'Jabalpur', state: 'Madhya Pradesh', pincode: '482001', latitude: 23.1815, longitude: 79.9864 },
  { name: 'Gwalior', district: 'Gwalior', state: 'Madhya Pradesh', pincode: '474001', latitude: 26.2183, longitude: 78.1828 },
  { name: 'Ujjain', district: 'Ujjain', state: 'Madhya Pradesh', pincode: '456001', latitude: 23.1765, longitude: 75.7885 },
  { name: 'Sagar', district: 'Sagar', state: 'Madhya Pradesh', pincode: '470001', latitude: 23.8388, longitude: 78.7378 },
  { name: 'Rewa', district: 'Rewa', state: 'Madhya Pradesh', pincode: '486001', latitude: 24.5362, longitude: 81.3037 },
  { name: 'Satna', district: 'Satna', state: 'Madhya Pradesh', pincode: '485001', latitude: 24.6005, longitude: 80.8322 },
  { name: 'Dewas', district: 'Dewas', state: 'Madhya Pradesh', pincode: '455001', latitude: 22.9676, longitude: 76.0534 },
  { name: 'Ratlam', district: 'Ratlam', state: 'Madhya Pradesh', pincode: '457001', latitude: 23.3315, longitude: 75.0367 },
  { name: 'Katni', district: 'Katni', state: 'Madhya Pradesh', pincode: '483501', latitude: 23.8343, longitude: 80.3894 },
  { name: 'Singrauli', district: 'Singrauli', state: 'Madhya Pradesh', pincode: '486889', latitude: 24.1992, longitude: 82.6645 },
  { name: 'Chhindwara', district: 'Chhindwara', state: 'Madhya Pradesh', pincode: '480001', latitude: 22.0574, longitude: 78.9382 },
  { name: 'Raipur', district: 'Raipur', state: 'Chhattisgarh', pincode: '492001', latitude: 21.2514, longitude: 81.6296 },
  { name: 'Bilaspur', district: 'Bilaspur', state: 'Chhattisgarh', pincode: '495001', latitude: 22.0797, longitude: 82.1409 },
  { name: 'Bhilai', district: 'Durg', state: 'Chhattisgarh', pincode: '490001', latitude: 21.1938, longitude: 81.3509 },
  { name: 'Korba', district: 'Korba', state: 'Chhattisgarh', pincode: '495677', latitude: 22.3595, longitude: 82.7501 },
  { name: 'Jagdalpur', district: 'Bastar', state: 'Chhattisgarh', pincode: '494001', latitude: 19.0748, longitude: 82.0085 },

  // Karnataka, Tamil Nadu, Telangana, Andhra Pradesh & Kerala
  { name: 'Bengaluru', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560001', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Bangalore', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560001', latitude: 12.9716, longitude: 77.5946 },
  { name: 'Peenya Industrial Area', district: 'Bengaluru Urban', state: 'Karnataka', pincode: '560058', latitude: 13.0285, longitude: 77.5197 },
  { name: 'Mysuru', district: 'Mysuru', state: 'Karnataka', pincode: '570001', latitude: 12.2958, longitude: 76.6394 },
  { name: 'Hubballi', district: 'Dharwad', state: 'Karnataka', pincode: '580020', latitude: 15.3647, longitude: 75.124 },
  { name: 'Mangaluru', district: 'Dakshina Kannada', state: 'Karnataka', pincode: '575001', latitude: 12.9141, longitude: 74.856 },
  { name: 'Belagavi', district: 'Belagavi', state: 'Karnataka', pincode: '590001', latitude: 15.8497, longitude: 74.4977 },
  { name: 'Kalaburagi', district: 'Kalaburagi', state: 'Karnataka', pincode: '585101', latitude: 17.3297, longitude: 76.8343 },
  { name: 'Davangere', district: 'Davangere', state: 'Karnataka', pincode: '577001', latitude: 14.4644, longitude: 75.9218 },
  { name: 'Tumakuru', district: 'Tumakuru', state: 'Karnataka', pincode: '572101', latitude: 13.3379, longitude: 77.1173 },
  { name: 'Shivamogga', district: 'Shivamogga', state: 'Karnataka', pincode: '577201', latitude: 13.9299, longitude: 75.5681 },

  { name: 'Chennai', district: 'Chennai', state: 'Tamil Nadu', pincode: '600001', latitude: 13.0827, longitude: 80.2707 },
  { name: 'Coimbatore', district: 'Coimbatore', state: 'Tamil Nadu', pincode: '641001', latitude: 11.0168, longitude: 76.9558 },
  { name: 'Madurai', district: 'Madurai', state: 'Tamil Nadu', pincode: '625001', latitude: 9.9252, longitude: 78.1198 },
  { name: 'Tiruchirappalli', district: 'Tiruchirappalli', state: 'Tamil Nadu', pincode: '620001', latitude: 10.7905, longitude: 78.7047 },
  { name: 'Salem', district: 'Salem', state: 'Tamil Nadu', pincode: '636001', latitude: 11.6643, longitude: 78.146 },
  { name: 'Tiruppur', district: 'Tiruppur', state: 'Tamil Nadu', pincode: '641601', latitude: 11.1085, longitude: 77.3411 },
  { name: 'Erode', district: 'Erode', state: 'Tamil Nadu', pincode: '638001', latitude: 11.341, longitude: 77.7172 },
  { name: 'Vellore', district: 'Vellore', state: 'Tamil Nadu', pincode: '632001', latitude: 12.9165, longitude: 79.1325 },
  { name: 'Tirunelveli', district: 'Tirunelveli', state: 'Tamil Nadu', pincode: '627001', latitude: 8.7139, longitude: 77.7567 },
  { name: 'Thoothukudi', district: 'Thoothukudi', state: 'Tamil Nadu', pincode: '628001', latitude: 8.7642, longitude: 78.1348 },
  { name: 'Hosur', district: 'Krishnagiri', state: 'Tamil Nadu', pincode: '635109', latitude: 12.7409, longitude: 77.8253 },
  { name: 'Puducherry', district: 'Puducherry', state: 'Puducherry', pincode: '605001', latitude: 11.9416, longitude: 79.8083 },

  { name: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', pincode: '500001', latitude: 17.385, longitude: 78.4867 },
  { name: 'Secunderabad', district: 'Hyderabad', state: 'Telangana', pincode: '500003', latitude: 17.4399, longitude: 78.4983 },
  { name: 'Warangal', district: 'Warangal', state: 'Telangana', pincode: '506002', latitude: 17.9689, longitude: 79.5941 },
  { name: 'Nizamabad', district: 'Nizamabad', state: 'Telangana', pincode: '503001', latitude: 18.6725, longitude: 78.0941 },
  { name: 'Karimnagar', district: 'Karimnagar', state: 'Telangana', pincode: '505001', latitude: 18.4386, longitude: 79.1288 },
  { name: 'Khammam', district: 'Khammam', state: 'Telangana', pincode: '507001', latitude: 17.2473, longitude: 80.1514 },

  { name: 'Visakhapatnam', district: 'Visakhapatnam', state: 'Andhra Pradesh', pincode: '530001', latitude: 17.6868, longitude: 83.2185 },
  { name: 'Vijayawada', district: 'NTR', state: 'Andhra Pradesh', pincode: '520001', latitude: 16.5062, longitude: 80.648 },
  { name: 'Guntur', district: 'Guntur', state: 'Andhra Pradesh', pincode: '522001', latitude: 16.3067, longitude: 80.4365 },
  { name: 'Nellore', district: 'Nellore', state: 'Andhra Pradesh', pincode: '524001', latitude: 14.4426, longitude: 79.9865 },
  { name: 'Tirupati', district: 'Tirupati', state: 'Andhra Pradesh', pincode: '517501', latitude: 13.6288, longitude: 79.4192 },
  { name: 'Kurnool', district: 'Kurnool', state: 'Andhra Pradesh', pincode: '518001', latitude: 15.8281, longitude: 78.0373 },
  { name: 'Rajahmundry', district: 'East Godavari', state: 'Andhra Pradesh', pincode: '533101', latitude: 17.0005, longitude: 81.804 },
  { name: 'Kakinada', district: 'Kakinada', state: 'Andhra Pradesh', pincode: '533001', latitude: 16.9891, longitude: 82.2475 },
  { name: 'Anantapur', district: 'Anantapur', state: 'Andhra Pradesh', pincode: '515001', latitude: 14.6819, longitude: 77.6006 },

  { name: 'Kochi', district: 'Ernakulam', state: 'Kerala', pincode: '682001', latitude: 9.9312, longitude: 76.2673 },
  { name: 'Thiruvananthapuram', district: 'Thiruvananthapuram', state: 'Kerala', pincode: '695001', latitude: 8.5241, longitude: 76.9366 },
  { name: 'Kozhikode', district: 'Kozhikode', state: 'Kerala', pincode: '673001', latitude: 11.2588, longitude: 75.7804 },
  { name: 'Thrissur', district: 'Thrissur', state: 'Kerala', pincode: '680001', latitude: 10.5276, longitude: 76.2144 },
  { name: 'Kollam', district: 'Kollam', state: 'Kerala', pincode: '691001', latitude: 8.8932, longitude: 76.6141 },
  { name: 'Kannur', district: 'Kannur', state: 'Kerala', pincode: '670001', latitude: 11.8745, longitude: 75.3704 },
  { name: 'Kottayam', district: 'Kottayam', state: 'Kerala', pincode: '686001', latitude: 9.5916, longitude: 76.5222 },
  { name: 'Palakkad', district: 'Palakkad', state: 'Kerala', pincode: '678001', latitude: 10.7867, longitude: 76.6548 },

  // West Bengal, Odisha & Northeast
  { name: 'Kolkata', district: 'Kolkata', state: 'West Bengal', pincode: '700001', latitude: 22.5726, longitude: 88.3639 },
  { name: 'Howrah', district: 'Howrah', state: 'West Bengal', pincode: '711101', latitude: 22.5958, longitude: 88.2636 },
  { name: 'Siliguri', district: 'Darjeeling', state: 'West Bengal', pincode: '734001', latitude: 26.7271, longitude: 88.3953 },
  { name: 'Asansol', district: 'Paschim Bardhaman', state: 'West Bengal', pincode: '713301', latitude: 23.6739, longitude: 86.9524 },
  { name: 'Durgapur', district: 'Paschim Bardhaman', state: 'West Bengal', pincode: '713201', latitude: 23.5204, longitude: 87.3119 },
  { name: 'Kharagpur', district: 'Paschim Medinipur', state: 'West Bengal', pincode: '721301', latitude: 22.346, longitude: 87.232 },
  { name: 'Bardhaman', district: 'Purba Bardhaman', state: 'West Bengal', pincode: '713101', latitude: 23.2324, longitude: 87.8615 },
  { name: 'Malda', district: 'Malda', state: 'West Bengal', pincode: '732101', latitude: 25.0108, longitude: 88.1411 },
  { name: 'Baharampur', district: 'Murshidabad', state: 'West Bengal', pincode: '742101', latitude: 24.1047, longitude: 88.2515 },
  { name: 'Haldia', district: 'Purba Medinipur', state: 'West Bengal', pincode: '721602', latitude: 22.0667, longitude: 88.0698 },

  { name: 'Bhubaneswar', district: 'Khordha', state: 'Odisha', pincode: '751001', latitude: 20.2961, longitude: 85.8245 },
  { name: 'Cuttack', district: 'Cuttack', state: 'Odisha', pincode: '753001', latitude: 20.4625, longitude: 85.883 },
  { name: 'Rourkela', district: 'Sundargarh', state: 'Odisha', pincode: '769001', latitude: 22.2604, longitude: 84.8536 },
  { name: 'Sambalpur', district: 'Sambalpur', state: 'Odisha', pincode: '768001', latitude: 21.4669, longitude: 83.9812 },
  { name: 'Berhampur', district: 'Ganjam', state: 'Odisha', pincode: '760001', latitude: 19.315, longitude: 84.7941 },
  { name: 'Puri', district: 'Puri', state: 'Odisha', pincode: '752001', latitude: 19.8135, longitude: 85.8312 },
  { name: 'Balasore', district: 'Balasore', state: 'Odisha', pincode: '756001', latitude: 21.4934, longitude: 86.9135 },

  { name: 'Guwahati', district: 'Kamrup Metropolitan', state: 'Assam', pincode: '781001', latitude: 26.1445, longitude: 91.7362 },
  { name: 'Silchar', district: 'Cachar', state: 'Assam', pincode: '788001', latitude: 24.8333, longitude: 92.7789 },
  { name: 'Dibrugarh', district: 'Dibrugarh', state: 'Assam', pincode: '786001', latitude: 27.4728, longitude: 94.912 },
  { name: 'Jorhat', district: 'Jorhat', state: 'Assam', pincode: '785001', latitude: 26.7509, longitude: 94.2037 },
  { name: 'Tezpur', district: 'Sonitpur', state: 'Assam', pincode: '784001', latitude: 26.6528, longitude: 92.7926 },
  { name: 'Agartala', district: 'West Tripura', state: 'Tripura', pincode: '799001', latitude: 23.8315, longitude: 91.2868 },
  { name: 'Shillong', district: 'East Khasi Hills', state: 'Meghalaya', pincode: '793001', latitude: 25.5788, longitude: 91.8933 },
  { name: 'Imphal', district: 'Imphal West', state: 'Manipur', pincode: '795001', latitude: 24.817, longitude: 93.9368 },
  { name: 'Aizawl', district: 'Aizawl', state: 'Mizoram', pincode: '796001', latitude: 23.7271, longitude: 92.7176 },
  { name: 'Dimapur', district: 'Dimapur', state: 'Nagaland', pincode: '797112', latitude: 25.9091, longitude: 93.7266 },
  { name: 'Gangtok', district: 'Gangtok', state: 'Sikkim', pincode: '737101', latitude: 27.3389, longitude: 88.6065 },
  { name: 'Itanagar', district: 'Papum Pare', state: 'Arunachal Pradesh', pincode: '791111', latitude: 27.0844, longitude: 93.6053 },

  // Punjab, Haryana, Chandigarh, Himachal Pradesh, Uttarakhand & J&K
  { name: 'Chandigarh', district: 'Chandigarh', state: 'Chandigarh', pincode: '160017', latitude: 30.7333, longitude: 76.7794 },
  { name: 'Mohali', district: 'SAS Nagar', state: 'Punjab', pincode: '160055', latitude: 30.7046, longitude: 76.7179 },
  { name: 'Panchkula', district: 'Panchkula', state: 'Haryana', pincode: '134109', latitude: 30.6942, longitude: 76.8606 },
  { name: 'Ludhiana', district: 'Ludhiana', state: 'Punjab', pincode: '141001', latitude: 30.901, longitude: 75.8573 },
  { name: 'Amritsar', district: 'Amritsar', state: 'Punjab', pincode: '143001', latitude: 31.634, longitude: 74.8723 },
  { name: 'Jalandhar', district: 'Jalandhar', state: 'Punjab', pincode: '144001', latitude: 31.326, longitude: 75.5762 },
  { name: 'Patiala', district: 'Patiala', state: 'Punjab', pincode: '147001', latitude: 30.3398, longitude: 76.3869 },
  { name: 'Bathinda', district: 'Bathinda', state: 'Punjab', pincode: '151001', latitude: 30.211, longitude: 74.9455 },
  { name: 'Pathankot', district: 'Pathankot', state: 'Punjab', pincode: '145001', latitude: 32.2643, longitude: 75.6421 },
  { name: 'Hoshiarpur', district: 'Hoshiarpur', state: 'Punjab', pincode: '146001', latitude: 31.5143, longitude: 75.9115 },
  { name: 'Moga', district: 'Moga', state: 'Punjab', pincode: '142001', latitude: 30.8165, longitude: 75.1717 },

  { name: 'Panipat', district: 'Panipat', state: 'Haryana', pincode: '132103', latitude: 29.3909, longitude: 76.9635 },
  { name: 'Ambala', district: 'Ambala', state: 'Haryana', pincode: '134003', latitude: 30.3782, longitude: 76.7767 },
  { name: 'Karnal', district: 'Karnal', state: 'Haryana', pincode: '132001', latitude: 29.6857, longitude: 76.9905 },
  { name: 'Hisar', district: 'Hisar', state: 'Haryana', pincode: '125001', latitude: 29.1492, longitude: 75.7217 },
  { name: 'Rohtak', district: 'Rohtak', state: 'Haryana', pincode: '124001', latitude: 28.8955, longitude: 76.6066 },
  { name: 'Sonipat', district: 'Sonipat', state: 'Haryana', pincode: '131001', latitude: 28.9931, longitude: 77.0151 },
  { name: 'Yamunanagar', district: 'Yamunanagar', state: 'Haryana', pincode: '135001', latitude: 30.129, longitude: 77.2674 },
  { name: 'Rewari', district: 'Rewari', state: 'Haryana', pincode: '123401', latitude: 28.192, longitude: 76.6191 },
  { name: 'Kurukshetra', district: 'Kurukshetra', state: 'Haryana', pincode: '136118', latitude: 29.9695, longitude: 76.8783 },

  { name: 'Dehradun', district: 'Dehradun', state: 'Uttarakhand', pincode: '248001', latitude: 30.3165, longitude: 78.0322 },
  { name: 'Haridwar', district: 'Haridwar', state: 'Uttarakhand', pincode: '249401', latitude: 29.9457, longitude: 78.1642 },
  { name: 'Roorkee', district: 'Haridwar', state: 'Uttarakhand', pincode: '247667', latitude: 29.8543, longitude: 77.888 },
  { name: 'Haldwani', district: 'Nainital', state: 'Uttarakhand', pincode: '263139', latitude: 29.2183, longitude: 79.513 },
  { name: 'Rudrapur', district: 'Udham Singh Nagar', state: 'Uttarakhand', pincode: '263153', latitude: 28.9875, longitude: 79.4141 },
  { name: 'Rishikesh', district: 'Dehradun', state: 'Uttarakhand', pincode: '249201', latitude: 30.0869, longitude: 78.2676 },
  { name: 'Kashipur', district: 'Udham Singh Nagar', state: 'Uttarakhand', pincode: '244713', latitude: 29.2104, longitude: 78.9619 },

  { name: 'Shimla', district: 'Shimla', state: 'Himachal Pradesh', pincode: '171001', latitude: 31.1048, longitude: 77.1734 },
  { name: 'Baddi', district: 'Solan', state: 'Himachal Pradesh', pincode: '173205', latitude: 30.9578, longitude: 76.7914 },
  { name: 'Solan', district: 'Solan', state: 'Himachal Pradesh', pincode: '173212', latitude: 30.9045, longitude: 77.0967 },
  { name: 'Mandi', district: 'Mandi', state: 'Himachal Pradesh', pincode: '175001', latitude: 31.7088, longitude: 76.932 },
  { name: 'Dharamshala', district: 'Kangra', state: 'Himachal Pradesh', pincode: '176215', latitude: 32.219, longitude: 76.3234 },

  { name: 'Jammu', district: 'Jammu', state: 'Jammu and Kashmir', pincode: '180001', latitude: 32.7266, longitude: 74.857 },
  { name: 'Srinagar', district: 'Srinagar', state: 'Jammu and Kashmir', pincode: '190001', latitude: 34.0837, longitude: 74.7973 },
  { name: 'Anantnag', district: 'Anantnag', state: 'Jammu and Kashmir', pincode: '192101', latitude: 33.7311, longitude: 75.1487 },
  { name: 'Leh', district: 'Leh', state: 'Ladakh', pincode: '194101', latitude: 34.1526, longitude: 77.5771 },
];

export const searchCuratedIndianTowns = (query, limit = 8) => {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];

  const isPin = /^\d{3,6}$/.test(q);
  const scored = [];

  for (const town of INDIAN_TOWNS) {
    const nameLower = town.name.toLowerCase();
    const districtLower = town.district.toLowerCase();
    const stateLower = town.state.toLowerCase();
    const pin = town.pincode;

    let score = 0;
    if (isPin) {
      if (pin === q) score = 120;
      else if (pin.startsWith(q)) score = 70;
    } else {
      if (nameLower === q) score = 120;
      else if (nameLower.startsWith(q)) score = 95;
      else if (nameLower.includes(q)) score = 70;
      else if (districtLower.startsWith(q)) score = 60;
      else if (districtLower.includes(q)) score = 45;
      else if (stateLower.startsWith(q)) score = 30;
    }

    if (score > 0) {
      scored.push({ town, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.town.name.localeCompare(b.town.name))
    .slice(0, limit)
    .map(({ town }) => ({
      id: `curated-${town.name.toLowerCase().replace(/\s+/g, '-')}-${town.pincode}`,
      name: town.name,
      displayName: `${town.name}, ${town.district}, ${town.state} ${town.pincode}, India`,
      city: town.name,
      district: town.district,
      state: town.state,
      pincode: town.pincode,
      latitude: town.latitude,
      longitude: town.longitude,
      source: 'india_directory',
    }));
};

export const findTownAnchorByDistrictOrState = (district, state) => {
  const d = String(district || '').trim().toLowerCase();
  const s = String(state || '').trim().toLowerCase();

  if (d) {
    const exact = INDIAN_TOWNS.find(
      (t) =>
        t.name.toLowerCase() === d ||
        t.district.toLowerCase() === d
    );
    if (exact) return exact;

    const partial = INDIAN_TOWNS.find(
      (t) =>
        t.name.toLowerCase().includes(d) ||
        t.district.toLowerCase().includes(d)
    );
    if (partial) return partial;
  }

  if (s) {
    const byState = INDIAN_TOWNS.find((t) => t.state.toLowerCase() === s);
    if (byState) return byState;
  }

  return null;
};

export const findNearestCuratedTown = (lat, lng) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  let nearest = null;
  let minKm = Infinity;

  for (const town of INDIAN_TOWNS) {
    const dLat = toRad(town.latitude - lat);
    const dLng = toRad(town.longitude - lng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat)) *
        Math.cos(toRad(town.latitude)) *
        Math.sin(dLng / 2) ** 2;
    const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (km < minKm) {
      minKm = km;
      nearest = town;
    }
  }

  return nearest ? { ...nearest, distanceKm: Number(minKm.toFixed(1)) } : null;
};
