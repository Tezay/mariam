import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DOCUMENT_URLS, OPERATOR_NAME, REPORTS_ERRORS, SUPPORT_EMAIL } from '@/lib/runtime-config';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">{title}</h3>
      {children}
    </section>
  );
}

export function PrivacyDialog({ tenant }: { tenant?: string | null }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          Vos données et confidentialité
        </button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Vos données</DialogTitle>
          <DialogDescription>
            Données traitées dans le cadre de votre compte, durées de conservation et destinataires.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 text-sm leading-relaxed text-muted-foreground">
          <Block title="Finalités">
            <p>
              Ces données permettent de vous donner accès à l’outil, d’attribuer les publications à
              leur auteur, de sécuriser le service et de vous prévenir de l’échéance de l’abonnement
              des sites que vous administrez.
            </p>
          </Block>

          <Block title="Données du compte">
            <p>
              Email, nom, rôle, site ou organisation de rattachement, date d’activation, et jour de
              dernière activité, que voient les administrateurs de vos sites et leurs superviseurs.
            </p>
          </Block>

          <Block title="Appareils connectés">
            <p>
              Pour chaque appareil où votre compte est ouvert : le type d’appareil et le navigateur,
              la façon de vous connecter, les dates de connexion et de dernière activité, jamais
              l’adresse IP. Supprimés à la déconnexion, sinon dans la semaine qui suit 30 jours sans
              activité ou un an de connexion.
            </p>
          </Block>

          <Block title="Journal d’activité">
            <p>
              Chaque action effectuée sur le service est enregistrée avec sa date, votre adresse IP
              et votre navigateur. Ce journal est conservé 6 mois, puis supprimé automatiquement.
            </p>
          </Block>

          {REPORTS_ERRORS && (
            <Block title="Rapports de panne">
              <p>
                Lorsqu’une page ou une action échoue, un rapport technique est envoyé à Sentry, qui
                nous aide à corriger les pannes : l’erreur, la page concernée, les dernières pages
                ouvertes et la version de votre navigateur. Ni votre nom, ni votre email, ni ce que
                vous avez saisi n’y figurent. Un rapport est conservé 90 jours au plus.
              </p>
            </Block>
          )}

          <Block title="Fin d’accès">
            <p>
              Lorsque votre établissement ferme votre compte, ses données sont supprimées, puis
              disparaissent des sauvegardes 30 jours plus tard. Les entrées de journal déjà écrites
              suivent leur propre durée de six mois.
            </p>
          </Block>

          <Block title="Responsable du traitement">
            <p>
              {tenant ?? 'Votre établissement'} décide qui dispose d’un compte et pour quelles
              missions, et reste responsable du traitement de ces données. Toute demande d’accès, de
              rectification ou de suppression lui revient. {OPERATOR_NAME || 'L’éditeur du service'}{' '}
              intervient comme sous-traitant et agit sur ses instructions.
            </p>
          </Block>

          <Block title="Sous-traitants ultérieurs">
            <p>
              La liste des sous-traitants ultérieurs (hébergement, stockage, envoi des e-mails,
              acheminement des connexions{REPORTS_ERRORS && ', suivi des pannes'}), leur
              localisation et leurs garanties{' '}
              {DOCUMENT_URLS.dpa ? (
                <>
                  figurent dans l’
                  <a
                    className="text-primary underline"
                    href={DOCUMENT_URLS.dpa}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    accord de sous-traitance
                  </a>
                  .
                </>
              ) : (
                'sont communiquées à votre établissement sur demande.'
              )}
            </p>
          </Block>

          <Block title="Mesures de sécurité">
            <ul className="ml-4 list-disc space-y-1">
              <li>Connexions chiffrées (TLS).</li>
              <li>Double authentification disponible, par application ou par passkey.</li>
              <li>
                Les mots de passe ne sont jamais conservés en clair et les secrets de double
                authentification sont chiffrés en base.
              </li>
              <li>
                Sauvegardes quotidiennes de la base de données, chiffrées et conservées 30 jours.
              </li>
            </ul>
          </Block>

          <div className="space-y-2 border-t border-border pt-4">
            <p>
              {SUPPORT_EMAIL && (
                <>
                  Pour toute question sur le service ou sur ce traitement, écrivez à{' '}
                  <a className="text-primary underline" href={`mailto:${SUPPORT_EMAIL}`}>
                    {SUPPORT_EMAIL}
                  </a>
                  .{' '}
                </>
              )}
              Les demandes portant sur vos droits doivent être adressées à{' '}
              {tenant ?? 'votre établissement'}.
            </p>
            <p>
              Les visiteurs des pages de menu relèvent d’un traitement distinct, décrit dans la{' '}
              <a
                className="text-primary underline"
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                notice de confidentialité publique
              </a>
              .
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
