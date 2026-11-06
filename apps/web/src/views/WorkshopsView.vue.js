/// <reference types="../../node_modules/.vue-global-types/vue_3.5_0_0_0.d.ts" />
import { ref } from 'vue';
import { api, errorMessage } from '../api';
const error = ref(''), saved = ref(''), file = ref(null), form = ref({ name: '', rfc: '', email: '', street: '', number: '', colony: '', postalCode: '', state: '', municipality: '' });
async function locate(reverse = false) { try {
    const params = reverse ? { state: form.value.state, municipality: form.value.municipality, colony: form.value.colony } : { postalCode: form.value.postalCode };
    const list = (await api.get('/locations', { params })).data;
    if (list[0])
        Object.assign(form.value, list[0]);
}
catch (e) {
    error.value = errorMessage(e);
} }
async function save() { try {
    if (!file.value)
        throw new Error('Selecciona una fotografía');
    if (file.value.size > 15 * 1024 * 1024) {
        error.value = 'La fotografía no debe superar 15 MB';
        return;
    }
    const data = await file.value.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(data)));
    await api.post('/workshops', { ...form.value, photo: { data: base64, mimeType: file.value.type } });
    saved.value = 'Taller registrado';
}
catch (e) {
    error.value = errorMessage(e);
} }
debugger; /* PartiallyEnd: #3632/scriptSetup.vue */
const __VLS_ctx = {};
let __VLS_components;
let __VLS_directives;
__VLS_asFunctionalElement(__VLS_intrinsicElements.div, __VLS_intrinsicElements.div)({
    ...{ class: "mb-5" },
});
__VLS_asFunctionalElement(__VLS_intrinsicElements.h1, __VLS_intrinsicElements.h1)({});
__VLS_asFunctionalElement(__VLS_intrinsicElements.p, __VLS_intrinsicElements.p)({});
if (__VLS_ctx.error) {
    const __VLS_0 = {}.VAlert;
    /** @type {[typeof __VLS_components.VAlert, typeof __VLS_components.vAlert, typeof __VLS_components.VAlert, typeof __VLS_components.vAlert, ]} */ ;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent(__VLS_0, new __VLS_0({
        type: "error",
    }));
    const __VLS_2 = __VLS_1({
        type: "error",
    }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    __VLS_3.slots.default;
    (__VLS_ctx.error);
    var __VLS_3;
}
if (__VLS_ctx.saved) {
    const __VLS_4 = {}.VAlert;
    /** @type {[typeof __VLS_components.VAlert, typeof __VLS_components.vAlert, typeof __VLS_components.VAlert, typeof __VLS_components.vAlert, ]} */ ;
    // @ts-ignore
    const __VLS_5 = __VLS_asFunctionalComponent(__VLS_4, new __VLS_4({
        type: "success",
    }));
    const __VLS_6 = __VLS_5({
        type: "success",
    }, ...__VLS_functionalComponentArgsRest(__VLS_5));
    __VLS_7.slots.default;
    (__VLS_ctx.saved);
    var __VLS_7;
}
const __VLS_8 = {}.VCard;
/** @type {[typeof __VLS_components.VCard, typeof __VLS_components.vCard, typeof __VLS_components.VCard, typeof __VLS_components.vCard, ]} */ ;
// @ts-ignore
const __VLS_9 = __VLS_asFunctionalComponent(__VLS_8, new __VLS_8({
    ...{ class: "pa-5" },
}));
const __VLS_10 = __VLS_9({
    ...{ class: "pa-5" },
}, ...__VLS_functionalComponentArgsRest(__VLS_9));
__VLS_11.slots.default;
const __VLS_12 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_13 = __VLS_asFunctionalComponent(__VLS_12, new __VLS_12({
    modelValue: (__VLS_ctx.form.name),
    label: "Nombre",
}));
const __VLS_14 = __VLS_13({
    modelValue: (__VLS_ctx.form.name),
    label: "Nombre",
}, ...__VLS_functionalComponentArgsRest(__VLS_13));
const __VLS_16 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_17 = __VLS_asFunctionalComponent(__VLS_16, new __VLS_16({
    modelValue: (__VLS_ctx.form.rfc),
    label: "RFC",
}));
const __VLS_18 = __VLS_17({
    modelValue: (__VLS_ctx.form.rfc),
    label: "RFC",
}, ...__VLS_functionalComponentArgsRest(__VLS_17));
const __VLS_20 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_21 = __VLS_asFunctionalComponent(__VLS_20, new __VLS_20({
    modelValue: (__VLS_ctx.form.email),
    label: "Correo de contacto",
}));
const __VLS_22 = __VLS_21({
    modelValue: (__VLS_ctx.form.email),
    label: "Correo de contacto",
}, ...__VLS_functionalComponentArgsRest(__VLS_21));
const __VLS_24 = {}.VRow;
/** @type {[typeof __VLS_components.VRow, typeof __VLS_components.vRow, typeof __VLS_components.VRow, typeof __VLS_components.vRow, ]} */ ;
// @ts-ignore
const __VLS_25 = __VLS_asFunctionalComponent(__VLS_24, new __VLS_24({}));
const __VLS_26 = __VLS_25({}, ...__VLS_functionalComponentArgsRest(__VLS_25));
__VLS_27.slots.default;
const __VLS_28 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_29 = __VLS_asFunctionalComponent(__VLS_28, new __VLS_28({}));
const __VLS_30 = __VLS_29({}, ...__VLS_functionalComponentArgsRest(__VLS_29));
__VLS_31.slots.default;
const __VLS_32 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_33 = __VLS_asFunctionalComponent(__VLS_32, new __VLS_32({
    modelValue: (__VLS_ctx.form.street),
    label: "Calle",
}));
const __VLS_34 = __VLS_33({
    modelValue: (__VLS_ctx.form.street),
    label: "Calle",
}, ...__VLS_functionalComponentArgsRest(__VLS_33));
var __VLS_31;
const __VLS_36 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_37 = __VLS_asFunctionalComponent(__VLS_36, new __VLS_36({}));
const __VLS_38 = __VLS_37({}, ...__VLS_functionalComponentArgsRest(__VLS_37));
__VLS_39.slots.default;
const __VLS_40 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_41 = __VLS_asFunctionalComponent(__VLS_40, new __VLS_40({
    modelValue: (__VLS_ctx.form.number),
    label: "Número",
}));
const __VLS_42 = __VLS_41({
    modelValue: (__VLS_ctx.form.number),
    label: "Número",
}, ...__VLS_functionalComponentArgsRest(__VLS_41));
var __VLS_39;
var __VLS_27;
const __VLS_44 = {}.VRow;
/** @type {[typeof __VLS_components.VRow, typeof __VLS_components.vRow, typeof __VLS_components.VRow, typeof __VLS_components.vRow, ]} */ ;
// @ts-ignore
const __VLS_45 = __VLS_asFunctionalComponent(__VLS_44, new __VLS_44({}));
const __VLS_46 = __VLS_45({}, ...__VLS_functionalComponentArgsRest(__VLS_45));
__VLS_47.slots.default;
const __VLS_48 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_49 = __VLS_asFunctionalComponent(__VLS_48, new __VLS_48({}));
const __VLS_50 = __VLS_49({}, ...__VLS_functionalComponentArgsRest(__VLS_49));
__VLS_51.slots.default;
const __VLS_52 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_53 = __VLS_asFunctionalComponent(__VLS_52, new __VLS_52({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.postalCode),
    label: "Código postal",
}));
const __VLS_54 = __VLS_53({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.postalCode),
    label: "Código postal",
}, ...__VLS_functionalComponentArgsRest(__VLS_53));
let __VLS_56;
let __VLS_57;
let __VLS_58;
const __VLS_59 = {
    onBlur: (...[$event]) => {
        __VLS_ctx.locate();
    }
};
var __VLS_55;
var __VLS_51;
const __VLS_60 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_61 = __VLS_asFunctionalComponent(__VLS_60, new __VLS_60({}));
const __VLS_62 = __VLS_61({}, ...__VLS_functionalComponentArgsRest(__VLS_61));
__VLS_63.slots.default;
const __VLS_64 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_65 = __VLS_asFunctionalComponent(__VLS_64, new __VLS_64({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.colony),
    label: "Colonia",
}));
const __VLS_66 = __VLS_65({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.colony),
    label: "Colonia",
}, ...__VLS_functionalComponentArgsRest(__VLS_65));
let __VLS_68;
let __VLS_69;
let __VLS_70;
const __VLS_71 = {
    onBlur: (...[$event]) => {
        __VLS_ctx.locate(true);
    }
};
var __VLS_67;
var __VLS_63;
var __VLS_47;
const __VLS_72 = {}.VRow;
/** @type {[typeof __VLS_components.VRow, typeof __VLS_components.vRow, typeof __VLS_components.VRow, typeof __VLS_components.vRow, ]} */ ;
// @ts-ignore
const __VLS_73 = __VLS_asFunctionalComponent(__VLS_72, new __VLS_72({}));
const __VLS_74 = __VLS_73({}, ...__VLS_functionalComponentArgsRest(__VLS_73));
__VLS_75.slots.default;
const __VLS_76 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_77 = __VLS_asFunctionalComponent(__VLS_76, new __VLS_76({}));
const __VLS_78 = __VLS_77({}, ...__VLS_functionalComponentArgsRest(__VLS_77));
__VLS_79.slots.default;
const __VLS_80 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_81 = __VLS_asFunctionalComponent(__VLS_80, new __VLS_80({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.state),
    label: "Estado",
}));
const __VLS_82 = __VLS_81({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.state),
    label: "Estado",
}, ...__VLS_functionalComponentArgsRest(__VLS_81));
let __VLS_84;
let __VLS_85;
let __VLS_86;
const __VLS_87 = {
    onBlur: (...[$event]) => {
        __VLS_ctx.locate(true);
    }
};
var __VLS_83;
var __VLS_79;
const __VLS_88 = {}.VCol;
/** @type {[typeof __VLS_components.VCol, typeof __VLS_components.vCol, typeof __VLS_components.VCol, typeof __VLS_components.vCol, ]} */ ;
// @ts-ignore
const __VLS_89 = __VLS_asFunctionalComponent(__VLS_88, new __VLS_88({}));
const __VLS_90 = __VLS_89({}, ...__VLS_functionalComponentArgsRest(__VLS_89));
__VLS_91.slots.default;
const __VLS_92 = {}.VTextField;
/** @type {[typeof __VLS_components.VTextField, typeof __VLS_components.vTextField, ]} */ ;
// @ts-ignore
const __VLS_93 = __VLS_asFunctionalComponent(__VLS_92, new __VLS_92({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.municipality),
    label: "Municipio",
}));
const __VLS_94 = __VLS_93({
    ...{ 'onBlur': {} },
    modelValue: (__VLS_ctx.form.municipality),
    label: "Municipio",
}, ...__VLS_functionalComponentArgsRest(__VLS_93));
let __VLS_96;
let __VLS_97;
let __VLS_98;
const __VLS_99 = {
    onBlur: (...[$event]) => {
        __VLS_ctx.locate(true);
    }
};
var __VLS_95;
var __VLS_91;
var __VLS_75;
const __VLS_100 = {}.VFileInput;
/** @type {[typeof __VLS_components.VFileInput, typeof __VLS_components.vFileInput, ]} */ ;
// @ts-ignore
const __VLS_101 = __VLS_asFunctionalComponent(__VLS_100, new __VLS_100({
    ...{ 'onUpdate:modelValue': {} },
    label: "Fotografía (máximo 15 MB)",
    accept: "image/*",
}));
const __VLS_102 = __VLS_101({
    ...{ 'onUpdate:modelValue': {} },
    label: "Fotografía (máximo 15 MB)",
    accept: "image/*",
}, ...__VLS_functionalComponentArgsRest(__VLS_101));
let __VLS_104;
let __VLS_105;
let __VLS_106;
const __VLS_107 = {
    'onUpdate:modelValue': (v => __VLS_ctx.file = Array.isArray(v) ? v[0] : v)
};
var __VLS_103;
const __VLS_108 = {}.VBtn;
/** @type {[typeof __VLS_components.VBtn, typeof __VLS_components.vBtn, typeof __VLS_components.VBtn, typeof __VLS_components.vBtn, ]} */ ;
// @ts-ignore
const __VLS_109 = __VLS_asFunctionalComponent(__VLS_108, new __VLS_108({
    ...{ 'onClick': {} },
    color: "accent",
}));
const __VLS_110 = __VLS_109({
    ...{ 'onClick': {} },
    color: "accent",
}, ...__VLS_functionalComponentArgsRest(__VLS_109));
let __VLS_112;
let __VLS_113;
let __VLS_114;
const __VLS_115 = {
    onClick: (__VLS_ctx.save)
};
__VLS_111.slots.default;
var __VLS_111;
var __VLS_11;
/** @type {__VLS_StyleScopedClasses['mb-5']} */ ;
/** @type {__VLS_StyleScopedClasses['pa-5']} */ ;
var __VLS_dollars;
const __VLS_self = (await import('vue')).defineComponent({
    setup() {
        return {
            error: error,
            saved: saved,
            file: file,
            form: form,
            locate: locate,
            save: save,
        };
    },
});
export default (await import('vue')).defineComponent({
    setup() {
        return {};
    },
});
; /* PartiallyEnd: #4569/main.vue */
