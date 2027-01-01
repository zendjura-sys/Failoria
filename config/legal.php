<?php

// Публічні реквізити оператора з https://gamecon.online/contacts.
return [
    'operator' => env('LEGAL_OPERATOR') ?: 'ФОП Шепченко Марк Тарасович',
    'email' => env('LEGAL_EMAIL') ?: 'support@gamecon.online',
    'address' => env('LEGAL_ADDRESS') ?: '',
    'country' => env('LEGAL_COUNTRY') ?: 'Ukraine',
    'updated' => env('LEGAL_UPDATED') ?: '',
    'tax_id' => env('LEGAL_TAX_ID') ?: '',
    'registry' => env('LEGAL_REGISTRY') ?: '',
    'phone' => env('LEGAL_PHONE') ?: '',
    'tax_status' => env('LEGAL_TAX_STATUS') ?: '',
];
