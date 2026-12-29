import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePhoneInput,
  validateName,
  validatePhone,
  validateAvatarUrl,
  validateBio,
  validateProfileForm,
  validatePasswordForm
} from '../src/utils/profileValidation.js';

test('sanitizePhoneInput strips non-digits and enforces 10-digit cap', () => {
  assert.equal(sanitizePhoneInput('9145632198'), '9145632198');
  assert.equal(sanitizePhoneInput('91456abc98'), '9145698');
  assert.equal(sanitizePhoneInput('91456 32198'), '9145632198');
  assert.equal(sanitizePhoneInput('91456321987'), '9145632198');
  assert.equal(sanitizePhoneInput('+91-91456-32198'), '9191456321');
});

test('validatePhone accepts only exact 10 digits', () => {
  assert.equal(validatePhone('9145632198'), '');
  assert.notEqual(validatePhone(''), '');
  assert.notEqual(validatePhone('914563219'), '');
  assert.notEqual(validatePhone('91456321987'), '');
  assert.notEqual(validatePhone('91456abc98'), '');
  assert.notEqual(validatePhone('+919145632198'), '');
  assert.notEqual(validatePhone('91456 32198'), '');
  assert.equal(validatePhone('', { required: false }), '');
});

test('validateName, validateAvatarUrl, and validateBio enforce constraints', () => {
  assert.equal(validateName('Asha Rao'), '');
  assert.notEqual(validateName('   '), '');
  assert.notEqual(validateName('A'), '');
  assert.notEqual(validateName('a'.repeat(51)), '');

  assert.equal(validateAvatarUrl(''), '');
  assert.equal(validateAvatarUrl('https://example.com/photo.jpg'), '');
  assert.notEqual(validateAvatarUrl('http://example.com/photo.jpg'), '');
  assert.notEqual(validateAvatarUrl('//evil.com/photo.jpg'), '');
  assert.notEqual(validateAvatarUrl('data:image/png;base64,iVBORw0KGgo='), '');
  assert.notEqual(validateAvatarUrl('javascript:alert(1)'), '');
  assert.notEqual(validateAvatarUrl('https://'), '');
  assert.notEqual(validateAvatarUrl('ftp://example.com/photo.png'), '');

  assert.equal(validateBio(''), '');
  assert.equal(validateBio('Villa host in Goa.'), '');
  assert.notEqual(validateBio('b'.repeat(501)), '');
});

test('validateProfileForm and validatePasswordForm return field-level errors', () => {
  const badProfile = validateProfileForm({
    name: ' ',
    phone: '914563219',
    avatar: 'javascript:void(0)',
    bio: 'x'.repeat(501)
  });
  assert.ok(badProfile.name);
  assert.ok(badProfile.phone);
  assert.ok(badProfile.avatar);
  assert.ok(badProfile.bio);

  assert.deepEqual(
    validateProfileForm({ name: 'Asha Rao', phone: '9145632198', avatar: '', bio: 'Traveler' }),
    {}
  );

  const badPw = validatePasswordForm({
    currentPassword: 'oldpassword',
    newPassword: 'short',
    confirmPassword: 'other'
  });
  assert.ok(badPw.newPassword);
  assert.ok(badPw.confirmPassword);

  const samePw = validatePasswordForm({
    currentPassword: 'password123',
    newPassword: 'password123',
    confirmPassword: 'password123'
  });
  assert.ok(samePw.newPassword);

  assert.deepEqual(
    validatePasswordForm({
      currentPassword: 'oldpassword',
      newPassword: 'newpassword1',
      confirmPassword: 'newpassword1'
    }),
    {}
  );
});
