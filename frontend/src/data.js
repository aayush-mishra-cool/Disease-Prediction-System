// Everything the 3D explorer says about the body lives here: organ facts,
// body systems, scroll chapters and symptom guides. Educational text only.

export const SYSTEMS = [
  { id: 'full', label: 'Full body' },
  { id: 'muscular', label: 'Muscles' },
  { id: 'skeletal', label: 'Skeleton' },
  { id: 'organs', label: 'Internal organs' },
  { id: 'nervous', label: 'Nervous' },
  { id: 'circulatory', label: 'Blood vessels' },
  { id: 'respiratory', label: 'Respiratory' },
  { id: 'digestive', label: 'Digestive' },
  { id: 'urinary', label: 'Urinary' },
  { id: 'endocrine', label: 'Endocrine' },
  { id: 'lymphatic', label: 'Lymphatic' },
  { id: 'reproductive', label: 'Reproductive' },
];

// Which mesh systems are drawn in each view. "organs" is every internal organ system.
const ORGAN_SYSTEMS = ['respiratory', 'digestive', 'urinary', 'endocrine', 'reproductive', 'heart', 'brain', 'sense'];
export const VIEW = {
  full: ['skin', 'muscular', 'skeletal', 'nervous', 'circulatory', 'lymphatic', ...ORGAN_SYSTEMS],
  muscular: ['muscular', 'skeletal'],
  skeletal: ['skeletal'],
  organs: ['skeletal', ...ORGAN_SYSTEMS],
  nervous: ['nervous', 'brain', 'skeletal', 'sense'],
  circulatory: ['circulatory', 'heart', 'skeletal'],
  respiratory: ['respiratory', 'skeletal', 'heart'],
  digestive: ['digestive', 'skeletal'],
  urinary: ['urinary', 'skeletal'],
  endocrine: ['endocrine', 'brain', 'skeletal'],
  lymphatic: ['lymphatic', 'circulatory', 'skeletal'],
  reproductive: ['reproductive', 'urinary', 'skeletal'],
};

export const PARTS = {
  brain: { name: 'Brain', system: 'Nervous system', fn: 'Controls thought, memory, movement, senses and every organ through nerves and hormones.' },
  hypothalamus: { name: 'Hypothalamus', system: 'Nervous and endocrine systems', fn: 'A small area under the brain that works as the body\'s thermostat. It raises the temperature set point during infection, which is what a fever is.' },
  pituitary: { name: 'Pituitary gland', system: 'Endocrine system', fn: 'The "master gland". Releases hormones that control growth, thyroid, adrenal glands and reproduction.' },
  eyes: { name: 'Eyes', system: 'Senses', fn: 'Focus light on the retina, which turns it into nerve signals sent to the brain through the optic nerve.' },
  ears: { name: 'Ears', system: 'Senses', fn: 'Turn sound into nerve signals. The inner ear also senses balance, so ear problems can cause dizziness.' },
  facial: { name: 'Facial muscles', system: 'Muscular system', fn: 'Thin muscles under the skin of the face used for expression, chewing and closing the eyes.' },
  cranialNerves: { name: 'Cranial nerves', system: 'Nervous system', fn: 'Twelve pairs of nerves from the brain to the face, eyes, ears, mouth and throat. The trigeminal nerve carries face pain.' },
  throat: { name: 'Throat (pharynx)', system: 'Respiratory and digestive systems', fn: 'A shared tube for air and food behind the nose and mouth. Infections here cause a sore throat.' },
  trachea: { name: 'Trachea', system: 'Respiratory system', fn: 'The windpipe. Carries air from the throat to the lungs, kept open by rings of cartilage.' },
  thyroid: { name: 'Thyroid gland', system: 'Endocrine system', fn: 'A butterfly-shaped gland in the neck. Its hormones set how fast the body uses energy.' },
  carotid: { name: 'Carotid arteries', system: 'Circulatory system', fn: 'The main arteries in the neck that carry blood to the brain and face.' },
  lungs: { name: 'Lungs', system: 'Respiratory system', fn: 'Take oxygen into the blood and remove carbon dioxide. About 12 to 20 breaths a minute at rest.' },
  heart: { name: 'Heart', system: 'Circulatory system', fn: 'A muscular pump that pushes blood through arteries to every organ and back through veins.' },
  ribs: { name: 'Rib cage', system: 'Skeletal system', fn: 'Twelve pairs of ribs that protect the heart and lungs and move with every breath.' },
  diaphragm: { name: 'Diaphragm', system: 'Muscular and respiratory systems', fn: 'The dome-shaped muscle under the lungs. It pulls down to draw air in.' },
  liver: { name: 'Liver', system: 'Digestive system', fn: 'Cleans the blood, makes bile to digest fat, stores energy and makes proteins.' },
  gallbladder: { name: 'Gallbladder', system: 'Digestive system', fn: 'Stores bile from the liver and squeezes it into the intestine after fatty meals.' },
  stomach: { name: 'Stomach', system: 'Digestive system', fn: 'Mixes food with acid and enzymes. Its lining protects it from its own acid.' },
  pancreas: { name: 'Pancreas', system: 'Digestive and endocrine systems', fn: 'Makes digestive enzymes and the hormones insulin and glucagon that control blood sugar.' },
  kidneys: { name: 'Kidneys', system: 'Urinary system', fn: 'Filter the blood, remove waste as urine and balance water, salts and blood pressure.' },
  adrenals: { name: 'Adrenal glands', system: 'Endocrine system', fn: 'Sit on top of the kidneys and make stress hormones like adrenaline and cortisol.' },
  smallIntestine: { name: 'Small intestine', system: 'Digestive system', fn: 'About 6 metres long. Absorbs most of the nutrients from food.' },
  largeIntestine: { name: 'Large intestine', system: 'Digestive system', fn: 'Absorbs water and forms stool. The appendix hangs from its start on the lower right.' },
  bladder: { name: 'Bladder', system: 'Urinary system', fn: 'Stores urine from the kidneys until you pass it.' },
  reproductive: { name: 'Reproductive organs', system: 'Reproductive system', fn: 'Organs in the pelvis that make sex hormones and allow reproduction.' },
  pelvis: { name: 'Pelvis', system: 'Skeletal system', fn: 'A ring of bones that carries the upper body onto the legs and protects pelvic organs.' },
  spine: { name: 'Spine', system: 'Skeletal system', fn: '33 vertebrae that hold the body upright and protect the spinal cord.' },
  spinalCord: { name: 'Spinal cord', system: 'Nervous system', fn: 'The main nerve cable from the brain down the back. Nerves branch from it to the whole body.' },
  nerves: { name: 'Peripheral nerves', system: 'Nervous system', fn: 'Carry movement signals out to muscles and touch, pain and temperature back to the brain.' },
  sciatic: { name: 'Sciatic nerve', system: 'Nervous system', fn: 'The longest nerve, from the lower back down each leg. Pressure on it causes sciatica.' },
  arteries: { name: 'Arteries', system: 'Circulatory system', fn: 'Carry oxygen-rich blood away from the heart. Shown in red.' },
  veins: { name: 'Veins', system: 'Circulatory system', fn: 'Bring blood back to the heart. Shown in blue.' },
  lymph: { name: 'Lymph nodes', system: 'Lymphatic and immune systems', fn: 'Small filters in the neck, armpits and groin. They swell when the immune system fights an infection.' },
  muscles: { name: 'Skeletal muscles', system: 'Muscular system', fn: 'Over 600 muscles pull on bones to move the body and make heat when you shiver.' },
  legMuscles: { name: 'Leg muscles', system: 'Muscular system', fn: 'Thigh and calf muscles for standing, walking and pumping blood back up the veins.' },
  bones: { name: 'Bones', system: 'Skeletal system', fn: '206 bones support the body, protect organs, store calcium and make blood cells in the marrow.' },
  joints: { name: 'Joints', system: 'Skeletal system', fn: 'Where bones meet. Cartilage and fluid let them move smoothly; worn or swollen joints hurt.' },
  skin: { name: 'Skin', system: 'Integumentary system', fn: 'The largest organ. Protects the body, senses touch and controls heat through sweat.' },
};

// Camera poses: target = point looked at, pos = camera position. Model is 1.8 units tall, feet at y=0.
export const CHAPTERS = [
  { id: 'intro', title: 'The human body', text: 'One model, every system. Scroll to travel through it from head to toe.', target: [0, 0.95, 0], pos: [0, 1.05, 4.2], far: true, parts: [], view: 'full' },
  { id: 'head', title: 'Head', text: 'The brain, eyes and ears sit inside the skull. Cranial nerves run to the face and facial muscles.', target: [0, 1.68, 0], pos: [0.45, 1.78, 0.75], parts: ['brain', 'eyes', 'ears', 'cranialNerves', 'facial'], view: 'full' },
  { id: 'neck', title: 'Neck', text: 'Air passes down the trachea, food down the throat. The thyroid and carotid arteries sit just beside them.', target: [0, 1.53, 0.02], pos: [-0.45, 1.6, 0.7], parts: ['throat', 'trachea', 'thyroid', 'carotid'], view: 'organs' },
  { id: 'chest', title: 'Chest', text: 'The rib cage protects the lungs and the heart, which pumps blood through the whole circulatory system.', target: [0, 1.31, 0.02], pos: [0.55, 1.42, 1.05], parts: ['heart', 'lungs', 'ribs'], view: 'organs' },
  { id: 'abdomen', title: 'Abdomen', text: 'Below the diaphragm: liver, stomach, pancreas, kidneys and many metres of intestine.', target: [0, 1.08, 0.02], pos: [-0.6, 1.15, 1.0], parts: ['liver', 'stomach', 'pancreas', 'kidneys', 'smallIntestine', 'largeIntestine'], view: 'organs' },
  { id: 'pelvis', title: 'Pelvis', text: 'The pelvic bones carry the body onto the legs and hold the bladder and reproductive organs.', target: [0, 0.93, 0], pos: [0.55, 1.0, 0.95], parts: ['pelvis', 'bladder', 'reproductive'], view: 'reproductive' },
  { id: 'legs', title: 'Legs', text: 'The biggest muscles and bones of the body, with arteries, veins and the sciatic nerve running down each leg.', target: [0, 0.5, 0], pos: [0.9, 0.7, 1.7], parts: ['legMuscles', 'arteries', 'veins', 'sciatic'], view: 'full' },
  { id: 'systems', title: 'Every system', text: 'Switch between muscles, skeleton, organs, nerves and vessels, or search a symptom.', target: [0, 0.95, 0], pos: [-1.2, 1.2, 3.6], far: true, parts: [], view: 'full' },
];

// Symptom guides. "areas" are where the symptom is commonly felt or involved; never a diagnosis.
export const SYMPTOMS = [
  { id: 'fever', label: 'Fever', words: ['fever', 'bukhar', 'temperature', 'chills'], parts: ['hypothalamus', 'lymph', 'arteries', 'skin'], view: 'full', cam: { target: [0, 1.1, 0], pos: [0.3, 1.3, 3.0], far: true },
    about: 'Fever is a raised body temperature. The hypothalamus raises its set point when the immune system releases signals during an infection; muscles shiver to make heat and blood vessels in the skin narrow.',
    areas: ['Hypothalamus (temperature control)', 'Immune system and lymph nodes', 'Blood circulation and skin'] },
  { id: 'cough', label: 'Cough', words: ['cough', 'khansi', 'phlegm', 'sputum'], parts: ['throat', 'trachea', 'lungs'], view: 'respiratory', cam: { target: [0, 1.38, 0.02], pos: [0.5, 1.5, 1.2] },
    about: 'A cough is a reflex that clears the airways. Irritation anywhere from the throat to the small airways of the lungs can set it off.',
    areas: ['Throat', 'Trachea (windpipe)', 'Bronchi and lungs'] },
  { id: 'headache', label: 'Headache', words: ['headache', 'head', 'sir dard', 'migraine'], parts: ['brain', 'cranialNerves', 'facial', 'carotid'], view: 'nervous', cam: { target: [0, 1.68, 0], pos: [0.5, 1.8, 0.8] },
    about: 'The brain itself does not feel pain. Headaches come from nerves, blood vessels, muscles and tissues around the brain, the scalp and the face.',
    areas: ['Nerves of the head and face', 'Blood vessels', 'Scalp, neck and face muscles'] },
  { id: 'chest', label: 'Chest pain', words: ['chest', 'seene'], parts: ['heart', 'lungs', 'ribs', 'diaphragm'], view: 'organs', cam: { target: [0, 1.3, 0.03], pos: [-0.5, 1.4, 1.05] },
    about: 'The chest holds the heart, lungs, food pipe, ribs and muscles, and pain can start in any of them. Sudden, heavy or spreading chest pain needs emergency care: call 108.',
    areas: ['Heart', 'Lungs and their lining', 'Ribs, chest muscles and food pipe'], urgent: true },
  { id: 'stomach', label: 'Stomach pain', words: ['stomach', 'pet', 'abdominal', 'belly', 'acidity', 'vomit'], parts: ['stomach', 'liver', 'pancreas', 'smallIntestine', 'largeIntestine', 'gallbladder'], view: 'digestive', cam: { target: [0, 1.08, 0.03], pos: [0.55, 1.15, 1.05] },
    about: 'Belly pain is felt in different places depending on the organ. Upper middle pain often involves the stomach, upper right the liver or gallbladder, lower right the appendix.',
    areas: ['Stomach', 'Liver and gallbladder', 'Pancreas', 'Small and large intestine'] },
  { id: 'back', label: 'Back pain', words: ['back', 'kamar', 'sciatica'], parts: ['spine', 'spinalCord', 'kidneys', 'sciatic', 'muscles'], view: 'skeletal', cam: { target: [0, 1.05, -0.05], pos: [0.6, 1.2, -1.2] },
    about: 'Most back pain comes from muscles, joints and discs of the spine. Pain on one side under the ribs can also come from a kidney.',
    areas: ['Spine and discs', 'Back muscles', 'Nerves leaving the spine', 'Kidneys (side of the back)'] },
  { id: 'joint', label: 'Joint pain', words: ['joint', 'knee', 'jodo', 'ghutna'], parts: ['joints', 'bones'], view: 'skeletal', cam: { target: [0, 0.75, 0], pos: [1.0, 1.0, 2.1] },
    about: 'Joints are lined with cartilage and fluid. Wear, swelling or infection in these tissues makes them painful and stiff.',
    areas: ['Knees, hips, shoulders and small joints', 'Cartilage and joint lining'] },
  { id: 'breath', label: 'Difficulty breathing', words: ['breath', 'saans', 'breathless', 'wheez'], parts: ['lungs', 'trachea', 'heart', 'diaphragm'], view: 'respiratory', cam: { target: [0, 1.33, 0.02], pos: [-0.55, 1.45, 1.15] },
    about: 'Breathing needs open airways, healthy lungs, a working diaphragm and a heart that moves blood. Severe breathlessness or blue lips need emergency care: call 108.',
    areas: ['Airways and lungs', 'Diaphragm', 'Heart'], urgent: true },
  { id: 'throat', label: 'Sore throat', words: ['sore throat', 'throat', 'gala', 'swallow'], parts: ['throat', 'lymph', 'thyroid'], view: 'organs', cam: { target: [0, 1.56, 0.03], pos: [0.45, 1.62, 0.7] },
    about: 'The throat is lined with tissue that swells and hurts when infected or irritated. Nearby lymph nodes in the neck often swell too.',
    areas: ['Pharynx and tonsils', 'Neck lymph nodes'] },
  { id: 'dizzy', label: 'Dizziness', words: ['dizz', 'chakkar', 'vertigo', 'balance'], parts: ['ears', 'brain', 'heart', 'carotid'], view: 'nervous', cam: { target: [0, 1.6, 0], pos: [-0.6, 1.7, 0.9] },
    about: 'Balance depends on the inner ear, the brain and steady blood flow to the head. A problem in any of these can make you feel dizzy.',
    areas: ['Inner ear (balance)', 'Brain', 'Heart and blood flow to the head'] },
];

export function findSymptom(text) {
  const q = text.trim().toLowerCase();
  if (!q) return null;
  return SYMPTOMS.find((s) => s.label.toLowerCase() === q)
    || SYMPTOMS.find((s) => s.words.some((w) => q.includes(w)))
    || null;
}
