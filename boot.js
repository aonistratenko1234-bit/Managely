renderSubjectSelector();
const requested=new URL(location.href).searchParams.get('subject');
loadSubject(Object.hasOwn(SUBJECT_REGISTRY,requested)?requested:studyUI.selectedStart(),true);
