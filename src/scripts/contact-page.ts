import { createRequestIds, readFields, sendMessage, showFieldErrors } from "./form";

const form = document.querySelector<HTMLFormElement>("[data-contact-form]");
const heading = document.querySelector<HTMLElement>("#titre");
const intro = document.querySelector<HTMLElement>("[data-intro]");
const formError = form?.querySelector<HTMLElement>("[data-form-error]");
const submit = form?.querySelector<HTMLButtonElement>("button[type=submit]");

if (form && heading && intro && formError && submit) {
  const requestId = createRequestIds();

  const send = async (): Promise<void> => {
    const payload = readFields(form);
    const result = await sendMessage({ ...payload, requestId: requestId(payload) });
    if (!result.ok) {
      const shown = showFieldErrors(form, result.error.details["fields"]);
      formError.textContent = shown
        ? ""
        : "Le message n'a pas pu être envoyé. Vérifiez votre connexion, puis réessayez.";
      return;
    }
    form.hidden = true;
    heading.textContent = "Message envoyé";
    intro.textContent = "Merci, il est bien enregistré. Je vous réponds par e-mail.";
    heading.focus();
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    formError.textContent = "";
    void send().finally(() => {
      submit.disabled = false;
    });
  });
}
