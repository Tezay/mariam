import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-site-subtle">{children}</div>
    </section>
  );
}

function Basis({ children }: { children: React.ReactNode }) {
  return <p className="pt-1 text-xs text-site-subtle">{children}</p>;
}

export function PrivacyPage({
  supportEmail,
  operatorName,
  legalNoticeUrl,
  reportsErrors,
}: {
  supportEmail: string;
  operatorName: string;
  legalNoticeUrl: string;
  reportsErrors: boolean;
}) {
  return (
    <div className="public-page min-h-screen">
      <main className="mx-auto max-w-2xl px-5 py-10">
        <Link
          to="/"
          className="mb-8 inline-flex items-center gap-1.5 text-sm text-site-subtle transition-colors hover:text-site-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour au menu
        </Link>

        <h1 className="text-xl font-semibold tracking-tight">Confidentialité</h1>
        <p className="mt-3 text-[0.9375rem] leading-relaxed">
          Vous consultez le menu sans compte, sans cookie et sans être suivi. Nous comptons les
          visites de façon anonyme. Si vous notez un menu, nous gardons la note, pas votre identité.
          Rien n’est vendu, rien ne sert à la publicité.
        </p>
        <p className="mt-3 text-sm text-site-subtle">
          Cette page s’adresse aux visiteurs des pages de menu, qui n’ont pas de compte.
        </p>

        <div className="mt-8 space-y-8">
          <Section title="Ce que nous mesurons">
            <p>
              Nous comptons les consultations des pages de menu, par site, par jour, par heure et
              selon le type de page consultée (menu du jour, d’un autre jour, écran d’affichage,
              arrivée par QR code). Ces compteurs sont agrégés et ne contiennent aucune donnée vous
              concernant. Rien n’est déposé sur votre appareil (sauf écran d’affichage TV : il garde
              un identifiant aléatoire, renouvelé chaque année, qui sert seulement à compter les
              écrans).
            </p>
            <p>
              Pour estimer le nombre de visiteurs distincts, votre adresse IP et votre navigateur
              sont pseudonymisés dès leur réception par un hachage à sens unique, dont la clé est
              renouvelée chaque jour. Ni l’adresse, ni le haché, ni la clé ne sont conservés : ils
              expirent sous 48 heures, et seuls les totaux quotidiens sont enregistrés. Le
              renouvellement quotidien de la clé exclut tout recoupement d’un jour sur l’autre.
            </p>
            <p>
              Ces pages utilisent également Umami, une solution de mesure d’audience que nous
              hébergeons nous-mêmes. Elle ne dépose pas de cookie, ne permet aucun suivi d’un site à
              l’autre et ne transmet aucune donnée à un tiers.
            </p>
            <Basis>
              Base légale : intérêt légitime (mesurer l’usage du service et vérifier son bon
              fonctionnement).
            </Basis>
          </Section>

          <Section title="Si vous notez un menu">
            <p>
              Le vote enregistre votre note, la date, le site, le plat éventuellement désigné et le
              jeu d’icônes présenté. Aucun nom, aucune adresse et aucun compte n’y est associé.
            </p>
            <p>
              Empêcher un même votant de se prononcer plusieurs fois suppose de reconnaître votre
              appareil pendant la journée. Deux éléments le permettent :
            </p>
            <ul className="ml-4 list-disc space-y-2">
              <li>
                <strong className="font-medium">Un identifiant aléatoire</strong>, stocké sur votre
                appareil, qui vous permet de modifier votre vote jusqu’à minuit. Il est répliqué
                dans plusieurs espaces de stockage du navigateur afin de résister à un effacement
                partiel, et retiré du vote dès le lendemain.
              </li>
              <li>
                <strong className="font-medium">Une empreinte technique de votre navigateur</strong>{' '}
                (configuration d’affichage, langue, fuseau horaire, capacités matérielles), calculée
                localement au moment du vote et jamais lors d’une simple consultation. Elle est
                produite par une bibliothèque libre s’exécutant dans votre navigateur ; aucun tiers
                ne la reçoit.
              </li>
            </ul>
            <p>
              Transmise par connexion chiffrée, cette empreinte est hachée avec une clé propre à
              votre établissement et renouvelée quotidiennement. Seul le haché est conservé, 48
              heures au maximum, hors de notre base de données. Il n’autorise aucun suivi d’un jour
              ni d’un établissement à l’autre.
            </p>
            <p>
              Pour afficher votre série d&rsquo;avis, les jours où vous avez voté restent dans le
              stockage de votre navigateur, sur cet appareil seulement : ils ne nous sont jamais
              envoyés.
            </p>
            <p>
              Seuls les gestionnaires du restaurant accèdent aux résultats. S&rsquo;ils le
              choisissent, un badge «&nbsp;Coup de cœur&nbsp;» marque publiquement les plats les
              plus aimés, d&rsquo;après assez de votes pour qu&rsquo;aucun votant ne soit
              reconnaissable.
            </p>
            <Basis>
              Base légale : intérêt légitime (recueillir un avis fiable). Ces deux éléments ne sont
              mis en œuvre qu’au moment du vote et n’ont aucune autre finalité.
            </Basis>
          </Section>

          <Section title="Si vous cherchez autour de vous">
            <p>
              Le bouton «&nbsp;Autour de moi&nbsp;» demande votre position à votre navigateur,
              seulement quand vous l’utilisez, et votre navigateur vous demande votre accord. Votre
              appareil l’arrondit à environ un kilomètre avant de l’envoyer : elle sert uniquement à
              classer les restaurants par distance.
            </p>
            <p>
              Elle ne figure pas dans l’adresse de la page, notre serveur ne l’enregistre pas, et
              elle disparaît quand vous quittez la page. Comme toute requête, elle peut figurer dans
              nos journaux techniques jusqu’à leur rotation.
            </p>
            <Basis>Base légale : intérêt légitime (répondre à la recherche que vous lancez).</Basis>
          </Section>

          <Section title="Vos réglages d’affichage">
            <p>
              Le thème, le contraste, la taille du texte, l’espacement et la police que vous
              choisissez dans «&nbsp;Affichage&nbsp;» restent dans le stockage de votre navigateur,
              sur cet appareil seulement. Ils ne nous sont jamais envoyés.
            </p>
          </Section>

          <Section title="Vos restaurants favoris">
            <p>
              Les restaurants que vous ajoutez à «&nbsp;Mes restaurants&nbsp;» restent dans le
              stockage de votre navigateur, sur cet appareil seulement. Pour afficher leur état et
              leur menu, la page les demande à notre serveur, qui ne les enregistre pas ; comme
              toute requête, ils peuvent figurer dans nos journaux techniques jusqu&rsquo;à leur
              rotation.
            </p>
            <p>
              Pour les effacer, retirez-les de vos favoris ou effacez les données de ce site dans
              votre navigateur.
            </p>
            <Basis>
              Base légale : intérêt légitime (afficher les restaurants que vous suivez).
            </Basis>
          </Section>

          {reportsErrors && (
            <Section title="Si une page tombe en panne">
              <p>
                Un rapport technique est envoyé à Sentry, le service qui nous aide à repérer et à
                corriger les pannes. Il contient l’erreur, la page concernée, les dernières pages
                ouvertes sur ce site et la version de votre navigateur. Ce que vous avez saisi n’y
                figure pas.
              </p>
              <p>
                Comme tout service que votre navigateur contacte, Sentry voit passer votre adresse
                IP ; le rapport lui demande de ne pas l’enregistrer. Sans panne, rien n’est envoyé.
                Un rapport est conservé 90 jours au plus.
              </p>
              <Basis>Base légale : intérêt légitime (corriger les pannes du service).</Basis>
            </Section>
          )}

          <Section title="Ce que nous ne faisons jamais">
            <ul className="ml-4 list-disc space-y-1.5">
              <li>Aucune publicité, aucun profilage, aucune revente.</li>
              <li>Aucun cookie publicitaire, aucun traceur appartenant à un tiers.</li>
              <li>Aucune adresse IP conservée en clair dans notre base de données.</li>
            </ul>
          </Section>

          <Section title="Durées de conservation">
            <p>
              Les compteurs de visites et les votes sont conservés 13 mois, afin de comparer une
              période à la même période de l’année précédente, puis supprimés automatiquement.
            </p>
            <p>
              Les éléments susceptibles de désigner un appareil ont des durées bien plus courtes :
              48 heures pour l’empreinte de navigateur et les clés quotidiennes, 26 heures pour les
              compteurs anti-abus, et l’identifiant d’appareil est retiré des votes dès le
              lendemain. Nos journaux techniques, tenus pour la sécurité du service, contiennent des
              adresses IP jusqu’à leur rotation.
            </p>
          </Section>

          <Section title="Qui traite ces données">
            <p>
              {operatorName ? `${operatorName}, éditeur de ce service,` : 'L’éditeur de ce service'}{' '}
              est responsable des traitements décrits sur cette page.
              {supportEmail && (
                <>
                  {' '}
                  Vous pouvez le contacter à{' '}
                  <a className="text-site-brand underline" href={`mailto:${supportEmail}`}>
                    {supportEmail}
                  </a>
                  .
                </>
              )}
            </p>
            <p>
              Les prestataires qui hébergent le service
              {reportsErrors
                ? ', acheminent ses connexions et reçoivent ses rapports de panne'
                : ' et acheminent ses connexions'}{' '}
              agissent comme sous-traitants. Leur liste, leur localisation et les garanties d’un
              éventuel transfert hors de l’Union européenne{' '}
              {legalNoticeUrl ? (
                <>
                  figurent dans les{' '}
                  <a
                    className="text-site-brand underline"
                    href={legalNoticeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    mentions légales
                  </a>
                  .
                </>
              ) : (
                'vous sont communiqués sur demande.'
              )}
            </p>
          </Section>

          <Section title="Vos droits">
            <p>
              Le jour même, votre appareil est reconnu : votre vote vous est présenté et reste
              modifiable. Effacer les données du site depuis votre navigateur détache définitivement
              votre appareil de ce vote.
            </p>
            <p>
              Passé ce délai, aucun élément ne relie plus un vote ou une consultation à une personne
              ou à un appareil. Nous sommes donc dans l’impossibilité d’identifier vos données pour
              donner suite à une demande d’accès, de rectification ou d’effacement. Cette
              impossibilité résulte de la conception même du service.
            </p>
            <p>
              {supportEmail && (
                <>
                  Pour toute question, écrivez-nous à{' '}
                  <a className="text-site-brand underline" href={`mailto:${supportEmail}`}>
                    {supportEmail}
                  </a>
                  .{' '}
                </>
              )}
              Vous pouvez {supportEmail && 'également '}introduire une réclamation auprès de la
              Commission nationale de l’informatique et des libertés (CNIL).
            </p>
          </Section>
        </div>

        <p className="mt-10 border-t border-site-line pt-5 text-xs text-site-subtle">
          Dernière mise à jour : 24 décembre 2026
        </p>
      </main>
    </div>
  );
}
