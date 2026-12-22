'use strict';
// Email wording. b is the business, s is the saved settings. Plain text only.
const EMAILS = (() => {
  const TRADES = [
    [/auto|car\b|tire|mechanic|garage/i, "People with car trouble want to see quickly what you work on, when you're open and how to reach you."],
    [/hair|barber|beauty|nail|salon|sugaring|spa\b|lash/i, 'New customers want to see your services, prices and hours before they pick a place.'],
    [/plumb|roof|clean|landscap|lawn|contract|home|appliance|electric|hvac|heating|paint|handy/i, 'When something breaks at home, people want to see quickly what you fix, where you work and how to call you.'],
    [/./, "New customers want to see what you offer, when you're open and how to reach you."]
  ];
  const trade = b => TRADES.find(t => t[0].test(b.category || 'other'))[1];
  const hi = b => `Hi ${(b.contact_name || '').trim().split(/\s+/)[0] || 'there'},`;
  const sign = s => `${s.sender_name}\n${s.postal_address}`;
  const found = b => {
    const where = b.city ? ` in ${b.city}` : '';
    if (!/\bmaps?\b/i.test(b.lead_source || '')) return `I came across ${b.name}${where}`;
    return `I found ${b.name} in a map listing${b.category ? ` under "${b.category.toLowerCase()}"` : ''}${where}`;
  };
  // The yearly fee is left out everywhere when it is set to 0.
  const fee = (s, t) => Number(s.yearly_fee) > 0 ? t.replace('FEE', `$${s.yearly_fee} a year for hosting`) : '';
  return {
    first: (b, s) => ({ subject: `A website for ${b.name}`, body: `${hi(b)}

I'm ${s.sender_name}, and I build one-page websites for small local businesses. ${found(b)} and searched for your website, but couldn't find one. If you already have one, sorry for the mix-up.

I'd like to build one for you. ${trade(b)}

The page would include:
- Your services, with prices if you want them shown
- Your hours and the area you cover, or directions to your door
- A button that calls you when someone taps it on their phone
- Your own photos and logo, if you have them

Here is how it works:
1. You reply "yes" and answer a few short questions by email.
2. I build the page and send you a private preview within 5 business days.
3. You tell me what to change, up to two rounds.
4. If you want to keep it, you pay $${s.site_price} once${fee(s, ', plus FEE, which keeps the page online')}. If you don't, you owe nothing and I take the preview down.

Your own web address, such as yourbusiness.com, is optional and costs extra each year. It would be registered in your name, so it stays yours.

Would you like me to build a preview for ${b.name}? Just reply "yes", or ask me anything first.

${sign(s)}

This is an advertisement for my web design service. If you don't want to hear from me again, reply "no" and I won't email you again.` }),

    follow_up: (b, s) => ({ subject: `Re: A website for ${b.name}`, body: `${hi(b)}

Last week I offered to build a one-page website for ${b.name}, and I wanted to check whether you saw it.

The short version:
- One page with your services, hours, contact details and photos, made to work well on phones
- A private preview within 5 business days of your answers
- $${s.site_price} once${fee(s, ' plus FEE')}, and only if you decide to keep it

You don't need to prepare anything. Reply "yes" and I'll send a few short questions. If you'd rather see an example first, reply "example" and I'll send you a sample page.

If it's not for you, there's nothing to do. This is my last email about it.

${sign(s)}

This is an advertisement for my web design service. Reply "no" and I'll take you off my list.` }),

    yes: (b, s) => ({ subject: `Re: A website for ${b.name}`, body: `${hi(b)}

Great, thanks for getting back to me. Reply with whatever you have for the questions below. Short answers are fine, and anything you skip is simply left off the page.

I need these to start:
1. What is the exact business name, as you want it written?
2. Which services should be listed?
3. Which town or area do you serve?
4. Which phone number or email should customers use?

These make the page better:
5. What are your prices, or should it say "free quote"?
6. What are your hours for each day?
7. Do customers visit you? If so, what is the address?
8. Do you have a logo, brand colors, or photos you own?
9. What should people know about you, in a sentence or two?
10. Do you have a license number that must appear on your ads?

What happens next:
- I send you a private preview within 5 business days of your answers.
- You check every detail and can ask for up to two rounds of changes.
- Nothing goes public until you approve it in writing.
- If you keep it, the price is $${s.site_price} once${fee(s, ', plus FEE. You can stop the hosting at any time, and the page then goes offline')}. If you don't, you owe nothing and I take the preview down.

A web address such as yourbusiness.com is optional, costs extra each year and is registered in your name. I'll tell you that cost before you decide.

${sign(s)}` }),

    answer: (b, s) => ({ subject: `Re: A website for ${b.name}`, body: `${hi(b)}

Thanks for getting back to me.

[Write your answer here]

A one-page site is $${s.site_price} once${fee(s, ' plus FEE')}, and only if you decide to keep it after seeing it. If you'd like me to build a preview, reply "yes" and I'll send a few short questions.

${sign(s)}` })
  };
})();
