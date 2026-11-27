const API_URL = 'http://localhost:5000/api';

// جلب سجلات المرضى
export const fetchPatients = async () => {
  try {
    const response = await fetch(`${API_URL}/patients`);
    if (!response.ok) throw new Error('Failed to fetch patients');
    return await response.json();
  } catch (error) {
    console.error('Error fetching patients:', error);
    return [];
  }
};

// إضافة مريض جديد
export const addPatient = async (patientData) => {
  try {
    const response = await fetch(`${API_URL}/patients`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(patientData),
    });
    if (!response.ok) throw new Error('Failed to add patient');
    return await response.json();
  } catch (error) {
    console.error('Error adding patient:', error);
    throw error;
  }
};