<?php

// Публічні реквізити оператора з https://gamecon.online/contacts.
return [
    'operator' => env('LEGAL_OPERATOR') ?: 'ФОП Шепченко Марк Тарасович',
    'email' => env('LEGAL_EMAIL') ?: 'support@gamecon.online',
];
