const courseIds = new Set(["L01-P01","L01-P02","L01-P03","L01-P04","L01-Q01","L01-Q02","L01-Q03","L01-Q04","L01-Q05","L01-Q06","L01-Q07","L01-Q08","L01-Q09","L01-Q10","L01-Q11","L01-Q12","L02-P01","L02-P02","L02-P03","L02-P04","L02-P05","L02-Q01","L02-Q02","L02-Q03","L02-Q04","L02-Q05","L02-Q07","L02-Q09","L02-Q10","L02-Q11","L02-Q12","L02-Q13","L02-Q14","L03-P01","L03-P02","L03-P03","L03-P04","L03-P05","L03-P06","L03-Q01","L03-Q02","L03-Q04","L03-Q05","L03-Q06","L03-Q07","L03-Q08","L03-Q09","L03-Q10","L03-Q11","L03-Q12","L03-Q13","L03-Q14","L04-P01","L04-P02","L04-P03","L04-P04","L04-P05","L04-P06","L04-P07","L04-P08","L04-Q01","L04-Q02","L04-Q05","L04-Q06","L04-Q07","L04-Q08","L04-Q09","L04-Q10","L04-Q11","L04-Q12","L04-Q13","L04-Q14","L04-Q15","L04-Q16","L04-Q17","L04-Q18","L04-Q19","L04-Q20","L04-Q21","L04-Q22","L04-Q23","L04-Q24","L04-Q25","L04-Q26","L04-Q27","L04-Q28","L04-Q29","L04-Q30","L04-S01","L05-P01","L05-P02","L05-P03","L05-P04","L05-P05","L05-P06","L05-Q01","L05-Q03","L05-Q04","L05-Q05","L05-Q08","L05-Q09","L05-Q14","L05-Q15","L05-Q16","L05-Q18","L05-Q19","L05-Q20","L05-Q21","L05-Q22","L05-Q23","L05-Q24","L05-Q25","L05-Q26","L06-P01","L06-P02","L06-P03","L06-P04","L06-P05","L06-Q01","L06-Q02","L06-Q03","L06-Q04","L06-Q05","L06-Q06","L06-Q07","L06-Q08","L06-Q09","L06-Q10","L06-Q11","L06-Q12","L06-Q13","L06-Q14","L06-Q15","L06-Q17","L06-Q18","L06-Q19","L06-Q20","L06-Q22","L06-Q23","L06-Q24","L06-Q26","L06-S01","L07-P01","L07-P02","L07-P03","L07-P04","L07-P05","L07-P06","L07-Q01","L07-Q02","L07-Q04","L07-Q05","L07-Q06","L07-Q07","L07-Q08","L07-Q09","L07-Q10","L07-Q11","L07-Q12","L07-Q13","L07-Q14","L07-Q15","L07-Q16","L07-Q17","L07-Q18","L07-Q19","L07-Q20","L07-Q21","L07-Q22","L07-Q23","L07-Q24","L07-Q25","L07-Q27","L07-Q28","L07-S01","L08-Q01","L08-Q02","L08-Q03","L08-Q04","L08-Q05","L08-Q06","L08-Q07","L08-Q08","L08-Q09","L08-Q10","L08-Q11","L08-Q12","L08-Q13","L08-Q14","L08-Q15","L08-Q16","L08-Q17","L08-Q18","L08-Q19","L08-Q20","L08-Q21","L08-Q22","L08-Q24","L09-P01","L09-P02","L09-P03","L09-P04","L09-Q01","L09-Q02","L09-Q03","L09-Q04","L09-Q05","L09-Q06","L09-Q07","L09-Q08","L09-Q09","L09-Q10","L09-Q11","L09-Q12","L09-Q13","L09-Q14","L09-Q15","L09-Q16","L09-Q17","L09-Q18","L09-Q19","L09-Q20","L09-S01","L11-P01","L11-P02","L11-P03","L11-P04","L11-P05","L11-P06","L11-P07","L11-P08","L11-Q01","L11-Q02","L11-Q03","L11-Q04","L11-Q05","L11-Q06","L11-Q07","L11-Q08","L11-Q10","L11-Q14","L11-Q15","L11-Q16","L11-S01","L12-Q01","L12-Q02","L12-Q03","L12-Q04","L12-Q05","L12-Q06","L12-Q07","L12-Q08","L12-Q09","L12-Q10","L12-Q11","L12-Q12","L12-Q13","L12-Q14","L12-Q15","L12-Q16","L12-Q17","L12-Q18","L12-Q19","L12-Q20","L12-Q21","L12-Q22","L12-Q23","L12-Q24","L12-Q25","L12-Q26","L12-S01","L13-Q01","L13-Q03","L13-Q04","L13-Q05","L13-Q06","L13-Q07","L13-Q08","L13-Q09","L13-Q10","L13-Q11","L13-Q12","L13-Q13","L13-Q14","L13-Q15","L13-Q16","L13-Q17","L13-Q18","L14-Q01","L14-Q02","L14-Q03","L14-Q04","L14-Q05","L14-Q07","L14-Q08","L14-Q09","L14-Q10","L14-Q11","L14-Q12","L14-Q13","L14-Q14","L14-Q15","L14-Q16","L14-Q17","L14-Q18","L14-Q19","L14-Q20","L14-S01","L15-P01","L15-P02","L15-P03","L15-P04","L15-Q01","L15-Q02","L15-Q03","L15-Q04","L15-Q05","L15-Q06","L15-Q07","L15-Q08","L15-Q10","L15-Q11","L15-Q12","L15-Q13","L15-Q14","L15-Q15","L15-Q16","L15-Q17","L15-Q18","L16-P01","L16-P02","L16-P03","L16-P04","L16-P05","L16-P06","L16-Q04","L16-Q05","L16-Q06","L16-Q12","L16-Q15","L16-Q16","L16-Q17","L16-Q20","L16-Q21","L16-Q22","L16-Q23","L16-Q24","L16-Q25","L16-Q26","L16-Q27","L16-Q28","L16-S01","L17-Q01","L17-Q02","L17-Q03","L17-Q04","L17-Q05","L17-Q06","L17-Q07","L17-Q11","L17-Q12","L17-Q13","L17-Q14","L17-Q15","L17-Q16","L17-Q17","L17-Q18","L17-Q19","L17-Q20","L18-Q01","L18-Q02","L18-Q03","L18-Q04","L18-Q05","L18-Q06","L18-Q07","L18-Q08","L18-Q09","L18-Q10","L18-Q11","L18-Q12","L18-Q13","L18-Q14","L18-Q15","L18-Q16","L18-Q17","L18-Q18","L19-P01","L19-P02","L19-P03","L19-P04","L19-P05","L19-P06","L19-Q01","L19-Q02","L19-Q03","L19-Q04","L19-Q07","L19-Q08","L19-Q12","L19-Q13","L19-Q14","L19-Q15","L19-Q16","L19-Q17","L19-Q18","L20-Q03","L20-Q05","L20-Q06","L20-Q07","L20-Q08","L20-Q09","L20-Q11","L20-Q12","L20-Q13","L20-Q14","L20-Q15","L20-Q16","L20-Q17","L20-Q18","L20-Q19","L20-Q20","L21-P01","L21-P02","L21-P03","L21-P04","L21-P05","L21-P06","L21-P07","L21-P08","L21-P09","L21-Q04","L21-Q09","L21-Q12","L21-S01","L23-P01","L23-P02","L23-P03","L23-P04","L23-P05","L23-Q03","L23-Q05","L23-Q06","L23-Q09","L23-Q10","L23-Q11","L23-Q12","L23-Q13","L23-Q14","L23-Q15","L23-Q16","L23-Q17","L23-Q18","L23-Q19","L23-S01","L24-P01","L24-P02","L24-P03","L24-P04","L24-P05","L24-P06","L24-Q08","L24-Q11","L24-Q12","L24-Q13","L24-Q14","L24-S01","L27-P01","L27-P02","L27-P03","L27-P04","L27-Q01","L27-Q06","L27-Q09","L27-Q10","L27-Q11","L27-Q12","L27-Q13","L27-Q14","L28-P01","L28-P02","L28-P03","L28-P04","L28-P05","L28-P06","L28-Q01","L28-Q02","L28-Q03","L28-Q05","L28-Q08","L28-Q09","L28-Q10","L28-Q11","L28-Q12","L28-Q13","L28-Q14","L28-Q15","L28-Q16","L28-S01","L29-P01","L29-P02","L29-P03","L29-Q01","L29-Q02","L29-Q05","L29-Q07","L29-Q08","L29-Q10","L29-Q11","L29-Q12","L29-Q13","L29-Q14","L29-Q15","L29-Q16","L29-Q17","L29-Q18","L29-S01","L30-Q01","L30-Q02","L30-Q03","L30-Q04","L30-Q05","L30-Q06","L30-Q07","L30-Q09","L30-Q10","L30-Q11","L30-Q12","L30-Q13","L30-Q14","L30-Q15","L30-Q16","L30-Q17","L30-Q18","L30-Q19","L30-Q20","L30-Q21","L30-Q22","L30-Q23","L30-Q24","L31-Q01","L31-Q02","L31-Q05","L31-Q07","L31-Q08","L31-Q09","L31-Q10","L31-Q11","L31-Q12","L31-Q13","L31-Q14","L31-Q15","L31-Q16","L31-Q17","L31-Q18","L32-Q02","L32-Q03","L32-Q04","L32-Q05","L32-Q06","L32-Q07","L32-Q08","L32-Q09","L32-Q10","L32-Q12","L32-Q13","L32-Q15","L32-Q16","L32-Q17","L32-Q18","L32-Q19","L32-Q20","L32-Q21","L32-Q22","L32-Q23","L32-Q24","L32-Q25","L32-Q26","L32-Q27","L32-Q28","L32-Q29","L32-Q30","L33-Q06","L33-Q07","L33-Q08","L33-Q09","L33-Q10","L33-Q11","L33-Q12","L33-Q13","L33-Q14","L33-Q15","L33-Q16","L33-Q17","L33-Q18","L33-S01","L34-Q01","L34-Q02","L34-Q03","L34-Q04","L34-Q05","L34-Q06","L34-Q07","L34-Q08","L34-Q09","L34-Q10","L34-Q11","L34-Q12","L34-Q13","L34-Q14","L34-Q15","L34-Q16","L34-Q17","L34-Q18","L34-Q19","L34-Q20","L34-S01","L35-P01","L35-P03","L35-P04","L35-P05","L35-P06","L35-P07","L35-P08","L35-P09","L35-P10","L35-P11","L35-P12","L35-P13","L35-P14","L35-P15","L35-P16","L35-P17","L35-P18","L35-P19","L35-P20","L35-P21","L35-P22","L35-P23","L35-P24","L35-P25","L35-P26","L35-P27","L35-P28","L36-P01","L36-P02","L36-P03","L36-P04","L36-P05","L36-P06","L36-P07","L36-P08","L36-P09","L36-P10","L36-P11","L36-P12","L36-P13","L36-P14","L36-P15","L36-P16","L36-P17","L36-P18","L36-S01","L37-P01","L37-P02","L37-P03","L37-P04","L37-P05","L37-P06","L37-P07","L37-P08","L37-P09","L37-P10","L37-P11","L37-P12","L37-P13","L37-P14","L37-P15","L37-P16","L37-P17","L37-P18","L37-S01","L38-P01","L38-P02","L38-P03","L38-P04","L38-P05","L38-P06","L38-P07","L38-P08","L38-P09","L38-P10","L38-P11","L38-P12","L38-P13","L38-P14","L38-P15","L38-P16","L38-P17","L38-P18","L38-P19","L38-P20","L38-P21","L38-P22","L39-P01","L39-P02","L39-P03","L39-P04","L39-P05","L39-P06","L39-P07","L39-P08","L39-P09","L39-P11","L39-P12","L39-P13","L39-P14","L39-P15","L39-P16","L39-P17","L39-P18","L39-P19","L39-P20","L39-P21","L39-P22","L39-P23","L39-P24","L40-P01","L40-P02","L40-P03","L40-P04","L40-P05","L40-P06","L40-P07","L40-P08","L40-P09","L40-P10","L40-P11","L40-P12","L40-P13","L40-P14","L40-P15","L40-P16","L40-P17","L40-P18","L40-P19","L40-P20","L40-P21","L40-P22","L40-P23","L40-P24","L41-P01","L41-P02","L41-P03","L41-P04","L41-P05","L41-P06","L41-P07","L41-P08","L41-P09","L41-P10","L41-P11","L41-P12","L41-P13","L41-P14","L41-P15","L41-P16","L42-Q01","L42-Q02","L42-Q03","L42-Q04","L42-Q05","L42-Q06","L42-Q07","L42-Q08","L42-Q09","L42-Q10","L42-Q11","L42-Q12","L42-Q13","L42-Q14","L42-S01","L43-Q01","L43-Q02","L43-Q03","L43-Q04","L43-Q05","L43-Q06","L43-Q07","L43-Q08","L43-Q09","L43-Q10","L43-Q11","L43-Q12","L43-Q13","L43-Q14","L43-Q15","L43-Q16","L44-P01","L44-P02","L44-P03","L44-P04","L44-P05","L44-P06","L44-P07","L44-P08","L44-P09","L44-P10","L44-P11","L44-P12","L44-P13","L44-P14","L44-P15","L44-P16","L44-P17","L44-P18","L44-P20","L44-P21","L44-P22","L44-P23","L44-P24"]);
const courseAdditions = {
  "L04": {
    "id": "L04-S01",
    "publicReader": "L04",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Cellular organization",
    "prompt": "Which domain is listed alongside Bacteria and Eukaryotes in the three-domain classification?",
    "options": [
      "Animals",
      "Archaea",
      "Fungi"
    ],
    "answer": [
      1
    ],
    "explanation": "Archaea form a separate domain. Fungi and animals belong to the eukaryotes.",
    "coreTakeaway": "Archaea form a separate domain. Fungi and animals belong to the eukaryotes.",
    "optionDetails": [
      {
        "why": "Animal cells are eukaryotic."
      },
      {
        "why": "Archaea lack a membrane-bound nucleus."
      },
      {
        "why": "Fungi belong to the eukaryotes."
      }
    ],
    "readerPages": {
      "L04": [
        1
      ]
    },
    "slideRef": "4:4,5",
    "studyRef": "Lecture 4",
    "bookRef": ""
  },
  "L06": {
    "id": "L06-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Endotoxin and inflammation",
    "prompt": "Which portion of LPS is most closely associated with its endotoxin activity?",
    "options": [
      "Lipid A",
      "O antigen",
      "Core sugars"
    ],
    "answer": [
      0
    ],
    "explanation": "The inflammatory effects of lipopolysaccharide are linked to lipid A. The O antigen distinguishes serotypes.",
    "coreTakeaway": "The inflammatory effects of lipopolysaccharide are linked to lipid A. The O antigen distinguishes serotypes.",
    "optionDetails": [
      {
        "why": "Lipid A accounts for the principal endotoxin effect."
      },
      {
        "why": "O antigen is the variable outer sugar chain."
      },
      {
        "why": "The core links outer sugars to the lipid portion."
      }
    ],
    "readerPages": {
      "L06": [
        1
      ]
    },
    "slideRef": "6:9",
    "studyRef": "Lecture 6",
    "bookRef": "Micro:26",
    "publicReader": "L06"
  },
  "L07": {
    "id": "L07-S01",
    "publicReader": "L07",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "A vector and its host",
    "prompt": "Which protozoan is paired with endodyogeny?",
    "options": [
      "Plasmodium",
      "Toxoplasma",
      "Trypanosoma"
    ],
    "answer": [
      1
    ],
    "explanation": "Endodyogeny is internal budding. The comparison distinguishes it from binary and multiple fission.",
    "coreTakeaway": "Endodyogeny is internal budding. The comparison distinguishes it from binary and multiple fission.",
    "optionDetails": [
      {
        "why": "Plasmodium illustrates multiple fission."
      },
      {
        "why": "The lecture pairs Toxoplasma with internal budding."
      },
      {
        "why": "The table pairs Trypanosoma with binary fission."
      }
    ],
    "readerPages": {
      "L07": [
        5
      ]
    },
    "slideRef": "7:21,22",
    "studyRef": "Lecture 7",
    "bookRef": ""
  },
  "L09": {
    "id": "L09-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Two patterns of diarrhea",
    "prompt": "Which combination fits dysentery more closely than watery diarrhea?",
    "options": [
      "Blood, mucus and tenesmus",
      "Large watery stools without blood",
      "Watery stools without urgency"
    ],
    "answer": [
      0
    ],
    "explanation": "These features suggest an inflammatory syndrome. They do not identify a single causative organism.",
    "coreTakeaway": "These features suggest an inflammatory syndrome. They do not identify a single causative organism.",
    "optionDetails": [
      {
        "why": "Blood and mucus with tenesmus support dysentery."
      },
      {
        "why": "Large watery stools fit the other syndrome."
      },
      {
        "why": "This pattern lacks the characteristic inflammatory signs."
      }
    ],
    "readerPages": {
      "L09": [
        3
      ]
    },
    "slideRef": "9:8–9",
    "studyRef": "Lecture 9",
    "bookRef": "FA1:164",
    "publicReader": "L09"
  },
  "L11": {
    "id": "L11-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Names and classification",
    "prompt": "What information does the label arbovirus convey?",
    "options": [
      "Genome size",
      "Capsid symmetry",
      "Mode of transmission"
    ],
    "answer": [
      2
    ],
    "explanation": "The label describes transmission by arthropods. Virus names may alternatively refer to structure, host or disease.",
    "coreTakeaway": "The label describes transmission by arthropods. Virus names may alternatively refer to structure, host or disease.",
    "optionDetails": [
      {
        "why": "The term gives no genome length."
      },
      {
        "why": "The name does not describe the capsid."
      },
      {
        "why": "The name refers to an arthropod vector."
      }
    ],
    "readerPages": {},
    "slideRef": "11:20",
    "studyRef": "Lecture 11",
    "bookRef": "Micro:300",
    "publicReader": "L11"
  },
  "L12": {
    "id": "L12-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "HPV risk groups",
    "prompt": "Which pair is in the higher-risk group for cervical cancer?",
    "options": [
      "16 and 18",
      "6 and 11",
      "42 and 44"
    ],
    "answer": [
      0
    ],
    "explanation": "Persistent infection with high-risk HPV types can increase cancer risk. A positive test alone does not diagnose cancer.",
    "coreTakeaway": "Persistent infection with high-risk HPV types can increase cancer risk. A positive test alone does not diagnose cancer.",
    "optionDetails": [
      {
        "why": "Both types belong to the high-risk group."
      },
      {
        "why": "These types are in the low-risk group."
      },
      {
        "why": "Both types are listed in the low-risk group."
      }
    ],
    "readerPages": {
      "L12": [
        19
      ]
    },
    "slideRef": "12:35",
    "studyRef": "Lecture 12",
    "bookRef": "FA1:244,683",
    "publicReader": "L12"
  },
  "L14": {
    "id": "L14-S01",
    "publicReader": "L14",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Post-exposure care",
    "prompt": "Which HIV enzyme produces DNA from an RNA template?",
    "options": [
      "Integrase",
      "Protease",
      "Reverse transcriptase"
    ],
    "answer": [
      2
    ],
    "explanation": "Reverse transcription converts RNA information to DNA. Integration is a separate event.",
    "coreTakeaway": "Reverse transcription converts RNA information to DNA. Integration is a separate event.",
    "optionDetails": [
      {
        "why": "Integrase acts on DNA that already exists."
      },
      {
        "why": "Protease cleaves proteins."
      },
      {
        "why": "Reverse transcriptase makes DNA from an RNA template."
      }
    ],
    "readerPages": {
      "L14": [
        1
      ]
    },
    "slideRef": "14:5,15",
    "studyRef": "Lecture 14",
    "bookRef": "Micro:58"
  },
  "L16": {
    "id": "L16-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Syndrome versus cause",
    "prompt": "A chest radiograph supports pneumonia. Which question still needs a separate answer?",
    "options": [
      "Is there a lung finding?",
      "Which organism is responsible?",
      "Which body system is affected?"
    ],
    "answer": [
      1
    ],
    "explanation": "Symptoms and imaging can establish a clinical diagnosis, while identifying its cause requires additional evidence.",
    "coreTakeaway": "Symptoms and imaging can establish a clinical diagnosis, while identifying its cause requires additional evidence.",
    "optionDetails": [
      {
        "why": "The radiograph already shows a pulmonary finding."
      },
      {
        "why": "A radiograph cannot by itself establish the pathogen."
      },
      {
        "why": "The site has already been localized to the lung."
      }
    ],
    "readerPages": {
      "L16": [
        1
      ]
    },
    "slideRef": "16:3",
    "studyRef": "Lecture 16",
    "bookRef": "",
    "publicReader": "L16"
  },
  "L21": {
    "id": "L21-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Reading clinical shorthand",
    "prompt": "What does the final letter of GPC describe in a clinical report?",
    "options": [
      "Cocci",
      "Capsule",
      "Culture"
    ],
    "answer": [
      0
    ],
    "explanation": "The abbreviation combines a staining category and a shape. These two descriptors alone cannot identify a species.",
    "coreTakeaway": "The abbreviation combines a staining category and a shape. These two descriptors alone cannot identify a species.",
    "optionDetails": [
      {
        "why": "Cocci describes a round shape."
      },
      {
        "why": "The abbreviation does not establish capsule status."
      },
      {
        "why": "The last letter refers to morphology."
      }
    ],
    "readerPages": {},
    "slideRef": "21:22",
    "studyRef": "Lecture 21",
    "bookRef": "Micro:25",
    "publicReader": "L21"
  },
  "L23": {
    "id": "L23-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "A symptom timeline",
    "prompt": "Which new symptom points toward pleural involvement in a patient with fever and cough?",
    "options": [
      "Itching between toes",
      "Painless parotid swelling",
      "Pain on deep inspiration"
    ],
    "answer": [
      2
    ],
    "explanation": "The timing of recurrent fever and respiratory symptoms matters. Pain triggered by inspiration is described as pleuritic.",
    "coreTakeaway": "The timing of recurrent fever and respiratory symptoms matters. Pain triggered by inspiration is described as pleuritic.",
    "optionDetails": [
      {
        "why": "This describes a skin symptom."
      },
      {
        "why": "This localizes to a salivary gland."
      },
      {
        "why": "Pain with inspiration is a pleuritic symptom."
      }
    ],
    "readerPages": {
      "L23": [
        3
      ]
    },
    "slideRef": "23:6–7",
    "studyRef": "Lecture 23",
    "bookRef": "FA2:85",
    "publicReader": "L23"
  },
  "L24": {
    "id": "L24-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Host terminology",
    "prompt": "Which feature defines a definitive host in parasitology?",
    "options": [
      "Sexual reproduction of the parasite",
      "Severe symptoms in the host",
      "An accidental exposure"
    ],
    "answer": [
      0
    ],
    "explanation": "Host categories describe the role of the host in the life cycle. Severity of symptoms does not determine that role.",
    "coreTakeaway": "Host categories describe the role of the host in the life cycle. Severity of symptoms does not determine that role.",
    "optionDetails": [
      {
        "why": "The sexual stage defines the definitive host in this example."
      },
      {
        "why": "Severity does not define the host category."
      },
      {
        "why": "An incidental exposure does not establish the reproductive stage."
      }
    ],
    "readerPages": {
      "L24": [
        1
      ]
    },
    "slideRef": "24:31",
    "studyRef": "Lecture 24",
    "bookRef": "Micro:230",
    "publicReader": "L24"
  },
  "L28": {
    "id": "L28-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Community urinary infections",
    "prompt": "Which organism accounts for the largest share of community-acquired UTIs?",
    "options": [
      "Legionella pneumophila",
      "Escherichia coli",
      "Streptococcus pneumoniae"
    ],
    "answer": [
      1
    ],
    "explanation": "E. coli is the predominant organism in this setting. The distribution can change with the patient population.",
    "coreTakeaway": "E. coli is the predominant organism in this setting. The distribution can change with the patient population.",
    "optionDetails": [
      {
        "why": "Legionella is not the leading cause in this group."
      },
      {
        "why": "E. coli predominates in the community data."
      },
      {
        "why": "The distribution shown does not put pneumococcus first."
      }
    ],
    "readerPages": {
      "L28": [
        2
      ]
    },
    "slideRef": "28:31",
    "studyRef": "Lecture 28",
    "bookRef": "",
    "publicReader": "L28"
  },
  "L29": {
    "id": "L29-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Occupational exposure",
    "prompt": "Which group is considered together after a blood exposure in healthcare?",
    "options": [
      "Measles, mumps and rubella",
      "Influenza, RSV and rhinovirus",
      "HBV, HCV and HIV"
    ],
    "answer": [
      2
    ],
    "explanation": "These three viruses are important in occupational exposure assessment. Management depends on the exposure and individual immunity.",
    "coreTakeaway": "These three viruses are important in occupational exposure assessment. Management depends on the exposure and individual immunity.",
    "optionDetails": [
      {
        "why": "The lecture groups these infections separately from bloodborne exposures."
      },
      {
        "why": "These are respiratory viruses."
      },
      {
        "why": "These are the three bloodborne viruses in the exposure assessment."
      }
    ],
    "readerPages": {
      "L29": [
        4
      ]
    },
    "slideRef": "29:22",
    "studyRef": "Lecture 29",
    "bookRef": "FA2:1034",
    "publicReader": "L29"
  },
  "L33": {
    "id": "L33-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Peripheral findings",
    "prompt": "Janeway lesions and Osler nodes are classic clues to which diagnosis?",
    "options": [
      "Infective endocarditis",
      "Uncomplicated cystitis",
      "Mumps"
    ],
    "answer": [
      0
    ],
    "explanation": "These peripheral signs can support suspicion of infective endocarditis. Neither sign is sufficient to make the diagnosis alone.",
    "coreTakeaway": "These peripheral signs can support suspicion of infective endocarditis. Neither sign is sufficient to make the diagnosis alone.",
    "optionDetails": [
      {
        "why": "The combination suggests endocarditis."
      },
      {
        "why": "These peripheral signs are not features of uncomplicated cystitis."
      },
      {
        "why": "Parotid swelling would be more characteristic of mumps."
      }
    ],
    "readerPages": {
      "L33": [
        3
      ]
    },
    "slideRef": "33:40",
    "studyRef": "Lecture 33",
    "bookRef": "FA2:114,115",
    "publicReader": "L33"
  },
  "L34": {
    "id": "L34-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Superficial mycoses",
    "prompt": "A fungal process affects the skin of the foot. Which name specifies that location?",
    "options": [
      "Tinea corporis",
      "Tinea pedis",
      "Tinea capitis"
    ],
    "answer": [
      1
    ],
    "explanation": "Athlete’s foot can affect the toe spaces or sole. The image illustrates plantar involvement, a different view from an interdigital case.",
    "coreTakeaway": "Athlete’s foot can affect the toe spaces or sole. The image illustrates plantar involvement, a different view from an interdigital case.",
    "optionDetails": [
      {
        "why": "Corporis refers to involvement of body skin."
      },
      {
        "why": "Pedis refers to the foot."
      },
      {
        "why": "Capitis describes scalp involvement."
      }
    ],
    "readerPages": {
      "L34": [
        5
      ]
    },
    "slideRef": "34:2,33–34,69",
    "studyRef": "Lecture 34",
    "bookRef": "Micro:219",
    "publicReader": "L34"
  },
  "L36": {
    "id": "L36-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Two forms of typhus",
    "prompt": "Which organism is associated with murine typhus?",
    "options": [
      "Rickettsia typhi",
      "Rickettsia prowazekii",
      "Orientia tsutsugamushi"
    ],
    "answer": [
      0
    ],
    "explanation": "Murine typhus is also called endemic typhus. Epidemic typhus is associated with R. prowazekii.",
    "coreTakeaway": "Murine typhus is also called endemic typhus. Epidemic typhus is associated with R. prowazekii.",
    "optionDetails": [
      {
        "why": "R. typhi is linked to murine typhus."
      },
      {
        "why": "This is the agent of epidemic typhus."
      },
      {
        "why": "This organism causes scrub typhus."
      }
    ],
    "readerPages": {
      "L36": [
        1
      ]
    },
    "slideRef": "36:9",
    "studyRef": "Lecture 36",
    "bookRef": "Micro:211",
    "publicReader": "L36"
  },
  "L37": {
    "id": "L37-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Clinical terminology",
    "prompt": "Which diagnosis is also called Hansen disease?",
    "options": [
      "Rubella",
      "Leprosy",
      "Tuberculosis"
    ],
    "answer": [
      1
    ],
    "explanation": "These two terms refer to the same disease. A shared bacterial genus does not make leprosy and tuberculosis interchangeable.",
    "coreTakeaway": "These two terms refer to the same disease. A shared bacterial genus does not make leprosy and tuberculosis interchangeable.",
    "optionDetails": [
      {
        "why": "Rubella is a viral illness."
      },
      {
        "why": "Hansen disease is another name for leprosy."
      },
      {
        "why": "Tuberculosis is a distinct mycobacterial disease."
      }
    ],
    "readerPages": {
      "L37": [
        1
      ]
    },
    "slideRef": "37:4",
    "studyRef": "Lecture 37",
    "bookRef": "Micro:204",
    "publicReader": "L37"
  },
  "L42": {
    "id": "L42-S01",
    "source": "Course review",
    "isPastExam": false,
    "isStarred": false,
    "format": "single",
    "topicTag": "Contact precautions",
    "prompt": "Which items are emphasized for contact precautions in addition to standard precautions?",
    "options": [
      "Gown and gloves",
      "A surgical mask alone",
      "Eye protection alone"
    ],
    "answer": [
      0
    ],
    "explanation": "Contact precautions address interactions with the patient and the surrounding environment. The lecture also emphasizes appropriate placement and dedicated equipment.",
    "coreTakeaway": "Contact precautions address interactions with the patient and the surrounding environment. The lecture also emphasizes appropriate placement and dedicated equipment.",
    "optionDetails": [
      {
        "why": "Gown and gloves reduce contamination during contact."
      },
      {
        "why": "A mask alone does not cover hands or clothing."
      },
      {
        "why": "Eye protection alone leaves hands and clothing uncovered."
      }
    ],
    "readerPages": {
      "L42": [
        3
      ]
    },
    "slideRef": "42:13,22",
    "studyRef": "Lecture 42",
    "bookRef": "",
    "publicReader": "L42"
  }
};

function courseQuestions(block) {
  const active = block.questions.filter(q => courseIds.has(q.id) && !q.outsideScope);
  if (courseAdditions[block.id]) active.push({...courseAdditions[block.id]});
  return active;
}
